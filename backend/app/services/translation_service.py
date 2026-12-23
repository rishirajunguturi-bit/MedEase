import json
import logging
import re
from abc import ABC, abstractmethod
from typing import Dict, Optional

from google import genai
from google.genai import types

from app.config import settings
from app.models.chat import StructuredAnswer
from app.models.user import SUPPORTED_LANGUAGES
from app.utils.prompts import TRANSLATION_SYSTEM_PROMPT

logger = logging.getLogger(__name__)


class BaseTranslationProvider(ABC):
    """Abstract translation interface so IndicTrans2 can be plugged in seamlessly later."""

    provider_name: str = "base"

    @abstractmethod
    def translate_text(
        self,
        text: str,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> str:
        raise NotImplementedError

    @abstractmethod
    def translate_structured(
        self,
        structured: StructuredAnswer,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> StructuredAnswer:
        raise NotImplementedError


class GeminiTranslationProvider(BaseTranslationProvider):
    """Gemini-backed medical translation provider."""

    provider_name = "gemini"

    def __init__(self):
        self._client: genai.Client | None = None

    def _get_client(self) -> genai.Client:
        if not settings.GEMINI_API_KEY:
            raise RuntimeError(
                "GEMINI_API_KEY is not configured. Set it in backend/.env to use translation."
            )
        if self._client is None:
            self._client = genai.Client(api_key=settings.GEMINI_API_KEY)
        return self._client

    def translate_text(
        self,
        text: str,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> str:
        if not text or target_language.lower() == source_language.lower():
            return text

        system_prompt = TRANSLATION_SYSTEM_PROMPT.format(
            source_language=source_language,
            target_language=target_language,
        )
        med_hint = f"Medicine name to preserve accurately: {medicine_name}\n\n" if medicine_name else ""
        prompt = f"{med_hint}Text to translate:\n{text}"

        client = self._get_client()
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                temperature=0.1,
            ),
        )
        return (response.text or text).strip()

    def translate_structured(
        self,
        structured: StructuredAnswer,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> StructuredAnswer:
        if target_language.lower() == source_language.lower():
            return structured

        payload: Dict[str, Optional[str]] = {
            k: v for k, v in structured.model_dump().items() if v is not None
        }
        if not payload:
            return structured

        system_prompt = TRANSLATION_SYSTEM_PROMPT.format(
            source_language=source_language,
            target_language=target_language,
        )
        med_hint = f"Medicine name to preserve accurately: {medicine_name}\n\n" if medicine_name else ""
        prompt = (
            f"{med_hint}Translate ONLY the string values in this JSON object to {target_language}. "
            f"Keep the JSON keys unchanged and return valid JSON:\n"
            f"{json.dumps(payload, ensure_ascii=False)}"
        )

        client = self._get_client()
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                temperature=0.1,
                response_mime_type="application/json",
            ),
        )

        raw = (response.text or "").strip()
        fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", raw, re.DOTALL)
        if fence_match:
            raw = fence_match.group(1)

        try:
            translated_dict = json.loads(raw)
            return StructuredAnswer(
                simple_explanation=translated_dict.get("simple_explanation", structured.simple_explanation),
                important_warnings=translated_dict.get("important_warnings", structured.important_warnings),
                side_effects=translated_dict.get("side_effects", structured.side_effects),
                precautions=translated_dict.get("precautions", structured.precautions),
            )
        except Exception as exc:
            logger.warning("Structured translation JSON parse failed, falling back per-field: %s", exc)
            return StructuredAnswer(
                simple_explanation=(
                    self.translate_text(structured.simple_explanation, target_language, source_language, medicine_name)
                    if structured.simple_explanation
                    else None
                ),
                important_warnings=(
                    self.translate_text(structured.important_warnings, target_language, source_language, medicine_name)
                    if structured.important_warnings
                    else None
                ),
                side_effects=(
                    self.translate_text(structured.side_effects, target_language, source_language, medicine_name)
                    if structured.side_effects
                    else None
                ),
                precautions=(
                    self.translate_text(structured.precautions, target_language, source_language, medicine_name)
                    if structured.precautions
                    else None
                ),
            )


class IndicTrans2TranslationProvider(BaseTranslationProvider):
    """
    Placeholder adapter for future local/hosted IndicTrans2 model integration.
    Supports English <-> Telugu, Hindi, Tamil, Kannada.
    """

    provider_name = "indictrans2"

    def translate_text(
        self,
        text: str,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> str:
        raise NotImplementedError("IndicTrans2 provider is not yet configured. Use Gemini provider.")

    def translate_structured(
        self,
        structured: StructuredAnswer,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> StructuredAnswer:
        raise NotImplementedError("IndicTrans2 provider is not yet configured. Use Gemini provider.")


class TranslationService:
    """Routes translation requests to the configured translation provider."""

    def __init__(self, provider: BaseTranslationProvider | None = None):
        self.provider: BaseTranslationProvider = provider or GeminiTranslationProvider()

    @staticmethod
    def validate_language(language: str) -> str:
        for supported in SUPPORTED_LANGUAGES:
            if supported.lower() == language.strip().lower():
                return supported
        raise ValueError(
            f"Unsupported language '{language}'. Supported languages: {', '.join(SUPPORTED_LANGUAGES)}."
        )

    def translate_text(
        self,
        text: str,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> str:
        target = self.validate_language(target_language)
        return self.provider.translate_text(text, target, source_language, medicine_name)

    def translate_structured_answer(
        self,
        structured: StructuredAnswer,
        target_language: str,
        source_language: str = "English",
        medicine_name: Optional[str] = None,
    ) -> StructuredAnswer:
        target = self.validate_language(target_language)
        return self.provider.translate_structured(structured, target, source_language, medicine_name)


translation_service = TranslationService()
