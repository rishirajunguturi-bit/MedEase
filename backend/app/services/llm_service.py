import logging
import time
from typing import Dict, List

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import settings
from app.utils.prompts import RAG_SYSTEM_PROMPT

logger = logging.getLogger(__name__)


class LLMServiceError(Exception):
    """Base error for Gemini LLM service failures with an HTTP status hint."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class LLMService:
    """Interfaces with Google Gemini API to simplify retrieved medicine leaflet passages."""

    def __init__(self):
        self._client: genai.Client | None = None
        self._configured_key: str | None = None

    def _get_client(self) -> genai.Client:
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key or api_key == "your_gemini_api_key":
            raise LLMServiceError(
                "GEMINI_API_KEY is not configured in backend/.env.",
                status_code=503,
            )
        if self._client is None or self._configured_key != api_key:
            self._client = genai.Client(api_key=api_key)
            self._configured_key = api_key
        return self._client

    def generate_answer(self, question: str, retrieved_chunks: List[Dict]) -> str:
        """
        Construct a grounded prompt from FAISS-retrieved leaflet passages and
        return a simplified explanation from Gemini.
        """
        if not retrieved_chunks:
            raise ValueError("retrieved_chunks cannot be empty when calling Gemini.")

        context_sections = []
        for idx, chunk in enumerate(retrieved_chunks, start=1):
            context_sections.append(
                f"[Passage {idx} | Chunk ID: {chunk['chunk_id']} | "
                f"Page: {chunk['page_number']} | Method: {chunk['extraction_method']}]\n"
                f"{chunk['text']}"
            )
        joined_context = "\n\n---\n\n".join(context_sections)

        user_prompt = (
            f"User Question: {question}\n\n"
            f"Retrieved Medicine Leaflet Passages:\n{joined_context}\n\n"
            "Instructions: Answer using ONLY the retrieved passages above. "
            "Follow the required answer format, cite the relevant Page number(s) from the passages, "
            "and if the passages do not contain enough information to answer, state that clearly."
        )

        client = self._get_client()
        max_attempts = 3
        response = None
        for attempt in range(1, max_attempts + 1):
            try:
                response = client.models.generate_content(
                    model=settings.GEMINI_MODEL,
                    contents=user_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=RAG_SYSTEM_PROMPT,
                        temperature=0.2,
                    ),
                )
                break
            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None) or 502
                msg = str(exc)
                if code in (429, 503) and attempt < max_attempts:
                    time.sleep(2 * attempt)
                    continue
                if code == 429:
                    raise LLMServiceError(
                        "Gemini API rate limit reached. Please wait a moment and try again.",
                        status_code=429,
                    ) from exc
                if code == 503:
                    raise LLMServiceError(
                        "Gemini model is temporarily busy. Please try again in a few seconds.",
                        status_code=503,
                    ) from exc
                if code in (401, 403) or "API_KEY_INVALID" in msg or "API key not valid" in msg:
                    raise LLMServiceError(
                        "Gemini API key is invalid or unauthorized. Please check backend/.env.",
                        status_code=401,
                    ) from exc
                logger.exception("Gemini APIError: %s", exc)
                raise LLMServiceError(
                    f"Gemini API request failed: {msg}",
                    status_code=502,
                ) from exc
            except TimeoutError as exc:
                raise LLMServiceError(
                    "Gemini API request timed out. Please try again.",
                    status_code=504,
                ) from exc
            except Exception as exc:
                logger.exception("Unexpected error calling Gemini: %s", exc)
                raise LLMServiceError(
                    f"Unexpected error communicating with Gemini API: {exc}",
                    status_code=502,
                ) from exc

        answer_text = (response.text or "").strip()
        if not answer_text:
            raise LLMServiceError(
                "Gemini returned an empty response. Please try rephrasing your question.",
                status_code=502,
            )

        return answer_text


llm_service = LLMService()
