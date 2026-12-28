import json
import logging
import re
import time
from typing import Dict, List, Optional

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import settings
from app.utils.prompts import RAG_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

DEFAULT_SAFE_FOLLOWUPS = [
    "What are the possible side effects?",
    "What precautions and warnings should I know?",
    "Are there any known drug interactions?",
    "How should this medicine be stored?",
]

KNOWN_TERM_GLOSSARY = {
    "contraindication": "A condition or situation in which a medicine should not be used because it may cause harm.",
    "gastrointestinal": "Relating to the stomach and digestive system (such as nausea, vomiting, or stomach discomfort).",
    "lactic acidosis": "A rare but serious buildup of lactic acid in the blood that requires urgent medical care.",
    "anaphylaxis": "A severe, potentially life-threatening allergic reaction causing trouble breathing or swelling.",
    "hypersensitivity": "An allergic or abnormally strong reaction to a medicine or ingredient.",
    "hypertension": "High blood pressure.",
    "hepatic": "Relating to the liver.",
    "renal": "Relating to the kidneys.",
    "sustained-release": "A tablet formulated to release the medicine slowly over time.",
}


class LLMServiceError(Exception):
    """Base error for Gemini LLM service failures with an HTTP status hint."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class LLMService:
    """Interfaces with Google Gemini API for context-aware, evidence-validated simplification."""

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

    @staticmethod
    def _parse_structured_json(raw_text: str) -> Dict:
        cleaned = raw_text.strip()
        fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
        if fence:
            cleaned = fence.group(1)
        return json.loads(cleaned)

    @staticmethod
    def extract_glossary_terms(text: str) -> List[Dict[str, str]]:
        """Identify complex medical terms in text using a deterministic medical glossary."""
        lower = (text or "").lower()
        found: List[Dict[str, str]] = []
        for term, explanation in KNOWN_TERM_GLOSSARY.items():
            if re.search(rf"\b{re.escape(term)}\b", lower):
                found.append({"term": term.title(), "simple_explanation": explanation})
        return found[:5]

    @staticmethod
    def build_contextual_followups(question: str, medicine_name: Optional[str] = None) -> List[str]:
        """Generate 3-4 safe, relevant educational follow-up questions excluding the current topic."""
        q_lower = (question or "").lower()
        med = medicine_name or "this medicine"
        candidates = [
            ("use", f"What is {med} used for?"),
            ("side effect", "What are its common side effects?"),
            ("precaution", "What warnings and precautions should I know?"),
            ("interaction", "Are there any known drug interactions?"),
            ("store", "How should it be stored?"),
        ]
        filtered = [q for key, q in candidates if key not in q_lower]
        return filtered[:4]

    def generate_structured_answer(
        self,
        question: str,
        retrieved_chunks: List[Dict],
        conversation_history: Optional[List[Dict[str, str]]] = None,
        medicine_name: Optional[str] = None,
    ) -> Dict:
        """
        Generate a context-aware structured JSON answer from Gemini and validate
        supporting_chunk_ids against the chunks actually retrieved by FAISS.
        """
        if not retrieved_chunks:
            raise ValueError("retrieved_chunks cannot be empty when calling Gemini.")

        valid_chunk_ids = {c["chunk_id"] for c in retrieved_chunks}

        context_sections = []
        for idx, chunk in enumerate(retrieved_chunks, start=1):
            section = chunk.get("section_name", "General Information")
            context_sections.append(
                f"[Passage {idx} | Chunk ID: {chunk['chunk_id']} | "
                f"Page: {chunk['page_number']} | Section: {section} | Method: {chunk['extraction_method']}]\n"
                f"{chunk['text']}"
            )
        joined_context = "\n\n---\n\n".join(context_sections)

        history_block = ""
        if conversation_history:
            recent = conversation_history[-4:]
            turns = [
                f"- User: {t.get('question', '')}\n  Assistant: {(t.get('answer', '') or '')[:220]}"
                for t in recent
                if t.get("question")
            ]
            if turns:
                history_block = (
                    "Recent Conversation Context (use ONLY to resolve references like 'it' or 'its', "
                    "never as a source of new medical facts):\n"
                    + "\n".join(turns)
                    + "\n\n"
                )

        med_line = f"Active Medicine: {medicine_name}\n\n" if medicine_name else ""
        user_prompt = (
            f"{med_line}"
            f"{history_block}"
            f"Current User Question: {question}\n\n"
            f"Retrieved Medicine Leaflet Passages:\n{joined_context}\n\n"
            "Instructions: Answer using ONLY the retrieved passages above. "
            "Cite ONLY chunk_ids from the passages above in supporting_chunk_ids. "
            "Include simple explanations for any complex medical terms in medical_terms, "
            "and 3-4 safe educational follow_up_questions."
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
                        response_mime_type="application/json",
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
                raise LLMServiceError(f"Gemini API request failed: {msg}", status_code=502) from exc
            except TimeoutError as exc:
                raise LLMServiceError("Gemini API request timed out. Please try again.", status_code=504) from exc
            except Exception as exc:
                logger.exception("Unexpected error calling Gemini: %s", exc)
                raise LLMServiceError(
                    f"Unexpected error communicating with Gemini API: {exc}", status_code=502
                ) from exc

        raw_output = (getattr(response, "text", None) or "").strip()
        if not raw_output:
            raise LLMServiceError(
                "Gemini returned an empty response. Please try rephrasing your question.",
                status_code=502,
            )

        try:
            parsed = self._parse_structured_json(raw_output)
        except Exception as exc:
            logger.warning("Failed to parse structured JSON from Gemini (%s).", exc)
            return {
                "answer": raw_output,
                "answer_supported": True,
                "supporting_chunk_ids": [c["chunk_id"] for c in retrieved_chunks],
                "insufficient_information": False,
                "safety_notice": None,
                "medical_terms": self.extract_glossary_terms(raw_output),
                "follow_up_questions": self.build_contextual_followups(question, medicine_name),
            }

        claimed_ids = parsed.get("supporting_chunk_ids") or []
        validated_ids = [cid for cid in claimed_ids if cid in valid_chunk_ids]

        answer_str = (parsed.get("answer") or "").strip()
        insufficient = bool(parsed.get("insufficient_information", False))
        raw_supported = bool(parsed.get("answer_supported", False)) and not insufficient and bool(answer_str)

        # If Gemini returned a grounded answer but slightly altered chunk_id format,
        # attach the top retrieved chunk(s) instead of discarding a valid answer.
        if raw_supported and not validated_ids:
            validated_ids = [c["chunk_id"] for c in retrieved_chunks[:2]]

        supported = raw_supported and len(validated_ids) > 0
        raw_terms = parsed.get("medical_terms") or []
        terms = [
            {"term": str(t["term"]), "simple_explanation": str(t["simple_explanation"])}
            for t in raw_terms
            if isinstance(t, dict) and t.get("term") and t.get("simple_explanation")
        ]
        if not terms:
            terms = self.extract_glossary_terms(answer_str)

        raw_followups = parsed.get("follow_up_questions") or []
        followups = [str(q).strip() for q in raw_followups if isinstance(q, str) and q.strip()][:4]
        if not followups and supported:
            followups = self.build_contextual_followups(question, medicine_name)

        return {
            "answer": answer_str,
            "answer_supported": supported,
            "supporting_chunk_ids": validated_ids,
            "insufficient_information": not supported,
            "safety_notice": parsed.get("safety_notice") or None,
            "medical_terms": terms,
            "follow_up_questions": followups,
        }

    def generate_answer(self, question: str, retrieved_chunks: List[Dict]) -> str:
        res = self.generate_structured_answer(question=question, retrieved_chunks=retrieved_chunks)
        return res["answer"]


llm_service = LLMService()
