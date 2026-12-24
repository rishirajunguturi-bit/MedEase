import json
import logging
import re
from typing import Dict, List, Optional

from google import genai
from google.genai import types

from app.config import settings

logger = logging.getLogger(__name__)

IDENTIFICATION_SYSTEM_PROMPT = """You are a careful medicine packaging and leaflet identification assistant.
Extract ONLY the medicine details explicitly present in the provided OCR/PDF text.

STRICT RULES:
1. Distinguish clearly between Brand Name (product name, e.g. "Pacimol-500", "Glycomet-500 SR", "Cetzine 10") and Active Ingredient (generic drug, e.g. "Paracetamol", "Metformin Hydrochloride", "Cetirizine Hydrochloride").
2. Do NOT assume a brand name and an active ingredient are the same unless explicitly stated.
3. If multiple active ingredients are present, list all of them in "combination_ingredients".
4. Extract "dosage_form" if present (e.g. "Tablet", "Sustained-Release Tablet", "Capsule", "Syrup", "Suspension", "Gel", "Injection").
5. Do NOT invent or guess missing strength, composition, dosage form, or manufacturer.
6. If the text is noisy, incomplete, or ambiguous, set "identification_status" to "ambiguous" and "needs_confirmation" to true.
7. If no medicine can be identified at all, set "identification_status" to "unidentified" and "needs_confirmation" to true.
8. Preserve exact numerical strengths and units (e.g. "500 mg", "500mg", "10 ml").
9. Return ONLY valid JSON matching this schema:
{
  "brand_name": string or null,
  "active_ingredient": string or null,
  "combination_ingredients": [string],
  "strength": string or null,
  "dosage_form": string or null,
  "manufacturer": string or null,
  "packaging_details": string or null,
  "identification_status": "identified" | "ambiguous" | "unidentified",
  "needs_confirmation": boolean,
  "confirmation_prompt": string or null
}"""


class MedicineIdentificationService:
    """Identifies structured medicine identity fields from extracted OCR/PDF text."""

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
    def _compute_missing_fields(
        brand_name: Optional[str],
        active_ingredient: Optional[str],
        strength: Optional[str],
        dosage_form: Optional[str],
        manufacturer: Optional[str],
    ) -> List[str]:
        missing: List[str] = []
        if not brand_name:
            missing.append("brand_name")
        if not active_ingredient:
            missing.append("active_ingredient")
        if not strength:
            missing.append("strength")
        if not dosage_form:
            missing.append("dosage_form")
        if not manufacturer:
            missing.append("manufacturer")
        return missing

    @classmethod
    def _fallback_regex_identify(cls, text: str) -> Dict:
        """Lightweight fallback when Gemini is unavailable or fails."""
        strength_match = re.search(r"\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|%))\b", text, re.IGNORECASE)
        strength = strength_match.group(1) if strength_match else None

        form_match = re.search(
            r"\b(sustained[- ]release\s+tablets?|tablets?|capsules?|syrup|suspension|injection|cream|gel|drops)\b",
            text,
            re.IGNORECASE,
        )
        dosage_form = form_match.group(1).title() if form_match else None

        known_ing = re.findall(
            r"\b(paracetamol|acetaminophen|ibuprofen|amoxicillin|metformin(?:\s+hydrochloride)?|aspirin|cetirizine(?:\s+hydrochloride)?|azithromycin|pantoprazole)\b",
            text,
            re.IGNORECASE,
        )
        unique_ings = list(dict.fromkeys(i.title() for i in known_ing))
        active_ingredient = unique_ings[0] if unique_ings else None

        status = "ambiguous" if (active_ingredient or strength) else "unidentified"
        missing = cls._compute_missing_fields(None, active_ingredient, strength, dosage_form, None)

        return {
            "brand_name": None,
            "medicine_name": None,
            "active_ingredient": active_ingredient,
            "combination_ingredients": unique_ings,
            "strength": strength,
            "dosage_form": dosage_form,
            "manufacturer": None,
            "packaging_details": None,
            "missing_fields": missing,
            "identification_status": status,
            "needs_confirmation": True,
            "confirmation_prompt": "Please confirm the exact brand name, active ingredient, and strength from your packaging.",
        }

    def identify_from_text(self, extracted_text: str) -> Dict:
        """Identify structured medicine metadata from extracted OCR/PDF text."""
        cleaned = (extracted_text or "").strip()
        if not cleaned:
            return {
                "brand_name": None,
                "medicine_name": None,
                "active_ingredient": None,
                "combination_ingredients": [],
                "strength": None,
                "dosage_form": None,
                "manufacturer": None,
                "packaging_details": None,
                "missing_fields": ["brand_name", "active_ingredient", "strength", "dosage_form", "manufacturer"],
                "identification_status": "unidentified",
                "needs_confirmation": True,
                "confirmation_prompt": "No readable text was found. Please enter or confirm the medicine name.",
            }

        client = self._get_client()
        if client is None:
            return self._fallback_regex_identify(cleaned)

        prompt = (
            "Analyze the following medicine leaflet or packaging OCR text and extract the "
            "structured medicine identification fields:\n\n"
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

            brand_name = parsed.get("brand_name") or parsed.get("medicine_name") or None
            ingredient = parsed.get("active_ingredient") or None
            combo = [str(c).strip() for c in (parsed.get("combination_ingredients") or []) if str(c).strip()]
            if not combo and ingredient:
                combo = [ingredient]
            strength = parsed.get("strength") or None
            dosage_form = parsed.get("dosage_form") or None
            manufacturer = parsed.get("manufacturer") or None
            packaging = parsed.get("packaging_details") or None

            status = parsed.get("identification_status", "ambiguous")
            if status not in ("identified", "ambiguous", "unidentified"):
                status = "ambiguous"

            missing = self._compute_missing_fields(
                brand_name, ingredient, strength, dosage_form, manufacturer
            )

            needs_conf = bool(parsed.get("needs_confirmation", False))
            if not brand_name and not ingredient:
                status = "unidentified"
                needs_conf = True
            elif not ingredient or not strength or status == "ambiguous":
                needs_conf = True
                if status == "identified" and not ingredient:
                    status = "ambiguous"

            return {
                "brand_name": brand_name,
                "medicine_name": brand_name,
                "active_ingredient": ingredient,
                "combination_ingredients": combo,
                "strength": strength,
                "dosage_form": dosage_form,
                "manufacturer": manufacturer,
                "packaging_details": packaging,
                "missing_fields": missing,
                "identification_status": status,
                "needs_confirmation": needs_conf,
                "confirmation_prompt": parsed.get("confirmation_prompt")
                or (
                    "Medicine details may be incomplete or ambiguous. Please confirm the medicine name and strength."
                    if needs_conf
                    else None
                ),
            }
        except Exception as exc:
            logger.warning("Gemini medicine identification failed, using regex fallback: %s", exc)
            return self._fallback_regex_identify(cleaned)


medicine_identification_service = MedicineIdentificationService()
