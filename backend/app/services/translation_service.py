import logging
import re
import time
from typing import Dict, Optional, Tuple

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import settings
from app.services.llm_service import llm_service

logger = logging.getLogger(__name__)

SUPPORTED_LANGUAGES: Dict[str, str] = {
    "en": "English",
    "te": "Telugu",
    "hi": "Hindi",
    "ta": "Tamil",
    "kn": "Kannada",
}

NAME_TO_CODE: Dict[str, str] = {name.lower(): code for code, name in SUPPORTED_LANGUAGES.items()}

TRANSLATION_SYSTEM_PROMPT = """You are a precise medical translator translating patient-friendly medicine information into {target_language}.

STRICT MEDICAL TRANSLATION RULES:
1. Preserve the exact original medical meaning.
2. Do not add new medical information during translation.
3. Do not remove or soften any warnings, contraindications, or precautions.
4. Preserve medicine brand names and active ingredient names accurately (keep in English or transliterate accurately alongside).
5. Preserve all numbers, measurements, frequencies, and units (e.g., 500 mg, 25°C, 24 hours) without converting units.
6. Preserve medical conditions and contraindications accurately.
7. Do not change the meaning of dosage-related instructions.
8. Do not invent translations for ambiguous medical terms; where an exact local-language equivalent is unavailable, keep the original medical term and explain it simply in {target_language}.
9. Return ONLY the translated text without extra commentary."""


class TranslationServiceError(Exception):
    """Raised when translation fails or an unsupported language is requested."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class TranslationService:
    """
    Handles language validation, Unicode script detection, question-to-English
    translation for FAISS retrieval, and medical-grade answer translation via
    the existing Gemini client.
    """

    def __init__(self):
        self._cache: Dict[Tuple[str, str, str], str] = {}

    @staticmethod
    def normalize_language(language: Optional[str]) -> Tuple[str, str]:
        """Validate and normalize a language code or name -> (code, full_name)."""
        raw = (language or "en").strip().lower()
        if raw in SUPPORTED_LANGUAGES:
            return raw, SUPPORTED_LANGUAGES[raw]
        if raw in NAME_TO_CODE:
            code = NAME_TO_CODE[raw]
            return code, SUPPORTED_LANGUAGES[code]
        raise ValueError(
            f"Unsupported language '{language}'. Supported codes: {', '.join(SUPPORTED_LANGUAGES.keys())}."
        )

    @staticmethod
    def detect_language(text: str) -> str:
        """Detect Indian language script from Unicode codepoints; defaults to 'en'."""
        if re.search(r"[\u0C00-\u0C7F]", text):
            return "te"
        if re.search(r"[\u0900-\u097F]", text):
            return "hi"
        if re.search(r"[\u0B80-\u0BFF]", text):
            return "ta"
        if re.search(r"[\u0C80-\u0CFF]", text):
            return "kn"
        return "en"

    def _call_gemini_translate(self, prompt: str, system_instruction: str) -> str:
        client = llm_service._get_client()
        max_attempts = 2
        for attempt in range(1, max_attempts + 1):
            try:
                response = client.models.generate_content(
                    model=settings.GEMINI_MODEL,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=0.1,
                    ),
                )
                translated = (getattr(response, "text", None) or "").strip()
                if not translated:
                    raise TranslationServiceError("Gemini returned an empty translation.", status_code=502)
                return translated
            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None) or 502
                if code in (429, 503) and attempt < max_attempts:
                    time.sleep(2)
                    continue
                raise TranslationServiceError(
                    f"Translation API error ({code}): {exc}",
                    status_code=429 if code == 429 else 502,
                ) from exc
            except TranslationServiceError:
                raise
            except Exception as exc:
                raise TranslationServiceError(f"Translation failed: {exc}", status_code=502) from exc

        raise TranslationServiceError("Translation failed after retries.", status_code=502)

    def translate_question_to_english(self, question: str, detected_or_selected: str) -> str:
        """Translate a non-English user question into English for FAISS semantic search."""
        cleaned = question.strip()
        if not cleaned:
            return cleaned
        if detected_or_selected == "en" and self.detect_language(cleaned) == "en":
            return cleaned

        cache_key = (cleaned, detected_or_selected, "en")
        if cache_key in self._cache:
            return self._cache[cache_key]

        prompt = (
            "Translate this medicine-related user question into clear English for document search. "
            "Preserve any medicine names, numbers, and units. Return ONLY the English question:\n\n"
            f"{cleaned}"
        )
        translated = self._call_gemini_translate(
            prompt=prompt,
            system_instruction="You are a concise medical query translator. Output only the English translation.",
        )
        self._cache[cache_key] = translated
        return translated

    def translate_explanation(self, text: str, target_language: str) -> str:
        """Translate a generated English explanation into the target language."""
        code, lang_name = self.normalize_language(target_language)
        cleaned = (text or "").strip()
        if not cleaned or code == "en":
            return cleaned

        cache_key = (cleaned, "en", code)
        if cache_key in self._cache:
            return self._cache[cache_key]

        system_prompt = TRANSLATION_SYSTEM_PROMPT.format(target_language=lang_name)
        prompt = f"Translate the following medicine explanation into {lang_name}:\n\n{cleaned}"
        translated = self._call_gemini_translate(prompt=prompt, system_instruction=system_prompt)
        self._cache[cache_key] = translated
        return translated


translation_service = TranslationService()
