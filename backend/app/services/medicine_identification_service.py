import json
import logging
import re
from typing import Dict, Optional

from google import genai
from google.genai import types

from app.config import settings

logger = logging.getLogger(__name__)

IDENTIFICATION_SYSTEM_PROMPT = """You are a careful medicine packaging and leaflet identification assistant.
Extract ONLY the medicine details explicitly present in the provided OCR/PDF text.

STRICT RULES:
1. Do NOT assume a brand name and an active ingredient are the same unless explicitly stated.
2. Do NOT invent or guess missing strength, composition, or manufacturer.
3. If the text is noisy, incomplete, or ambiguous (e.g. only a partial name or unclear OCR), set "identification_status" to "ambiguous" and "needs_confirmation" to true.
4. If no medicine can be identified at all, set "identification_status" to "unidentified" and "needs_confirmation" to true.
5. Preserve exact numerical strengths and units (e.g. "500 mg", "500mg", "10 ml").
6. Return ONLY valid JSON matching this schema:
{
  "medicine_name": string or null,
  "active_ingredient": string or null,
  "strength": string or null,
  "manufacturer": string or null,
  "packaging_details": string or null,
  "identification_status": "identified" | "ambiguous" | "unidentified",
  "needs_confirmation": boolean,
  "confirmation_prompt": string or null
}"""


class MedicineIdentificationService:
    """Identifies medicine name, active ingredient, strength, and manufacturer from extracted text."""

    def __init__(self):
        self._client: genai.Client | None = None
        self._configured_key: str | None = None

    def _get_client(self) -> genai.Client | None:
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key or api_key == "your_gemini_api_key":
            return None
        if self._client is None or self._configured_key != api_key:
            self._client = genai.Client(api_key=api_key)
            self._configured_key = api_key
        return self._client

    @staticmethod
    def _fallback_regex_identify(text: str) -> Dict:
        """Lightweight fallback when Gemini is unavailable or fails."""
        strength_match = re.search(r"\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|%))\b", text, re.IGNORECASE)
        strength = strength_match.group(1) if strength_match else None

        known_ing = re.search(
            r"\b(paracetamol|acetaminophen|ibuprofen|amoxicillin|metformin|aspirin|cetirizine|azithromycin|pantoprazole)\b",
            text,
            re.IGNORECASE,
        )
        active_ingredient = known_ing.group(1).title() if known_ing else None

        status = "ambiguous" if (active_ingredient or strength) else "unidentified"
        return {
            "medicine_name": None,
            "active_ingredient": active_ingredient,
            "strength": strength,
            "manufacturer": None,
            "packaging_details": None,
            "identification_status": status,
            "needs_confirmation": True,
            "confirmation_prompt": "Please confirm the exact medicine name and strength from your packaging.",
        }

    def identify_from_text(self, extracted_text: str) -> Dict:
        """Identify structured medicine metadata from extracted OCR/PDF text."""
        cleaned = (extracted_text or "").strip()
        if not cleaned:
            return {
                "medicine_name": None,
                "active_ingredient": None,
                "strength": None,
                "manufacturer": None,
                "packaging_details": None,
                "identification_status": "unidentified",
                "needs_confirmation": True,
                "confirmation_prompt": "No readable text was found. Please enter or confirm the medicine name.",
            }

        client = self._get_client()
        if client is None:
            return self._fallback_regex_identify(cleaned)

        prompt = (
            "Analyze the following medicine leaflet or packaging OCR text and extract the "
            "medicine identification fields:\n\n"
            f"{cleaned[:3500]}"
        )
        try:
            response = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=IDENTIFICATION_SYSTEM_PROMPT,
                    temperature=0.1,
                    response_mime_type="application/json",
                ),
            )
            raw = (response.text or "").strip()
            fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", raw, re.DOTALL)
            if fence:
                raw = fence.group(1)
            parsed = json.loads(raw)

            med_name = parsed.get("medicine_name") or None
            ingredient = parsed.get("active_ingredient") or None
            strength = parsed.get("strength") or None
            manufacturer = parsed.get("manufacturer") or None
            packaging = parsed.get("packaging_details") or None
            status = parsed.get("identification_status", "ambiguous")
            if status not in ("identified", "ambiguous", "unidentified"):
                status = "ambiguous"

            # Never treat an incomplete/ambiguous name as fully identified without confirmation
            needs_conf = bool(parsed.get("needs_confirmation", False))
            if not med_name and not ingredient:
                status = "unidentified"
                needs_conf = True
            elif status == "ambiguous":
                needs_conf = True

            return {
                "medicine_name": med_name,
                "active_ingredient": ingredient,
                "strength": strength,
                "manufacturer": manufacturer,
                "packaging_details": packaging,
                "identification_status": status,
                "needs_confirmation": needs_conf,
                "confirmation_prompt": parsed.get("confirmation_prompt")
                or (
                    "Medicine details may be incomplete or ambiguous. Please confirm the medicine name."
                    if needs_conf
                    else None
                ),
            }
        except Exception as exc:
            logger.warning("Gemini medicine identification failed, using regex fallback: %s", exc)
            return self._fallback_regex_identify(cleaned)


medicine_identification_service = MedicineIdentificationService()
