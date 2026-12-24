import json
import logging
import re
import uuid
from typing import Dict, List, Optional

from google.genai import errors as genai_errors
from google.genai import types

from app.config import settings
from app.services.llm_service import LLMServiceError, llm_service
from app.services.translation_service import TranslationServiceError, translation_service

logger = logging.getLogger(__name__)

MEDICAL_DISCLAIMER = (
    "This AI Symptom Guidance provides general educational information only. "
    "It does not diagnose medical conditions, prescribe medicines, or replace evaluation "
    "by a qualified doctor. If your symptoms worsen or feel severe, seek medical care promptly."
)

URGENT_SYMPTOM_PATTERNS: List[str] = [
    r"\b(difficulty breathing|shortness of breath|trouble breathing|can'?t breathe|breathless)\b",
    r"\b(chest pain|chest tightness|chest pressure|pain radiating to arm)\b",
    r"\b(confusion|confused|loss of consciousness|unconscious|fainted|fainting|unresponsive)\b",
    r"\b(neck stiffness|stiff neck)\b",
    r"\b(seizure|seizures|convulsion|convulsions|fits)\b",
    r"\b(severe allergic reaction|anaphylaxis|swelling of (?:face|lips|tongue|throat)|throat closing)\b",
    r"\b(serious dehydration|severe dehydration|unable to keep fluids down|no urine|not urinating)\b",
    r"\b(severe bleeding|coughing up blood|vomiting blood|blood in stool)\b",
]

PRESCRIPTION_DOSAGE_GUARD = re.compile(
    r"\b(take \d+|mg|ml|tablet|capsule|prescribe|antibiotic|amoxicillin|azithromycin|ibuprofen|paracetamol \d+)\b",
    re.IGNORECASE,
)


def _extract_json(raw_text: str) -> Dict:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    return {}


class SymptomGuidanceService:
    """
    Independent AI Symptom Understanding & General Guidance workflow.
    Completely separate from uploaded medicine leaflet RAG.
    Enforces backend medical safety and urgent-care escalation.
    """

    def __init__(self):
        # Isolated in-memory session store keyed by session_id
        self._sessions: Dict[str, List[Dict[str, str]]] = {}

    @staticmethod
    def _detect_urgent_symptoms(text: str) -> List[str]:
        matched: List[str] = []
        for pattern in URGENT_SYMPTOM_PATTERNS:
            m = re.search(pattern, text, re.IGNORECASE)
            if m:
                matched.append(m.group(0).strip())
        return matched

    @staticmethod
    def _sanitize_guidance_list(items: Optional[List[str]]) -> List[str]:
        if not isinstance(items, list):
            return []
        safe: List[str] = []
        for item in items:
            if not isinstance(item, str):
                continue
            text = item.strip()
            if not text:
                continue
            if PRESCRIPTION_DOSAGE_GUARD.search(text):
                continue
            safe.append(text)
        return safe[:6]

    def _build_urgent_response(
        self,
        session_id: str,
        urgent_matches: List[str],
        target_code: str,
        target_name: str,
    ) -> Dict:
        urgent_guidance = [
            "Seek immediate medical evaluation right away—call 112 (in India) or your local emergency number, or go to the nearest emergency department.",
            "Do not wait for symptoms to improve on their own or rely on an AI assistant during potentially urgent warning signs.",
            "If someone is with you, let them know what you are experiencing so they can help you get urgent care.",
        ]
        warning_signs = [
            "Difficulty breathing or shortness of breath",
            "Chest pain, tightness, or pressure",
            "Confusion, fainting, or loss of consciousness",
            "Swelling of the face, lips, tongue, or throat (severe allergic reaction)",
            "Seizures, stiff neck with severe headache, or inability to keep fluids down",
        ]
        summary = (
            "You reported potentially urgent warning signs ("
            + ", ".join(dict.fromkeys(urgent_matches))
            + "). Immediate medical evaluation is strongly recommended."
        )
        disclaimer = MEDICAL_DISCLAIMER

        if target_code != "en":
            try:
                summary = translation_service.translate_explanation(summary, target_code)
                urgent_guidance = [
                    translation_service.translate_explanation(g, target_code) for g in urgent_guidance
                ]
                warning_signs = [
                    translation_service.translate_explanation(w, target_code) for w in warning_signs
                ]
                disclaimer = translation_service.translate_explanation(disclaimer, target_code)
            except TranslationServiceError:
                pass

        return {
            "session_id": session_id,
            "urgency_level": "urgent",
            "reported_symptoms": list(dict.fromkeys(urgent_matches)),
            "symptom_summary": summary,
            "possible_explanations": [
                "Because these symptoms can sometimes be associated with serious medical conditions, an in-person urgent medical assessment is needed rather than a general explanation."
            ],
            "general_guidance": urgent_guidance,
            "follow_up_questions": [],
            "warning_signs": warning_signs,
            "medical_disclaimer": disclaimer,
            "language": target_code,
            "language_name": target_name,
        }

    def analyze(
        self,
        symptoms: str,
        language: str = "en",
        session_id: Optional[str] = None,
    ) -> Dict:
        text = (symptoms or "").strip()
        if not text:
            raise ValueError("Please describe the symptoms you are experiencing.")

        target_code, target_name = translation_service.normalize_language(language)
        sid = (session_id or "").strip() or str(uuid.uuid4())

        detected_lang = translation_service.detect_language(text)
        try:
            english_text = translation_service.translate_question_to_english(text, detected_lang)
        except TranslationServiceError:
            english_text = text

        history = self._sessions.setdefault(sid, [])
        history.append({"role": "user", "text": english_text})

        # 1. Backend safety check FIRST — never delay urgent-care guidance
        urgent_matches = self._detect_urgent_symptoms(english_text)
        if urgent_matches:
            resp = self._build_urgent_response(sid, urgent_matches, target_code, target_name)
            history.append({"role": "assistant", "text": resp["symptom_summary"]})
            return resp

        # 2. Gemini structured symptom guidance
        structured = self._call_gemini_symptom_guidance(english_text, history[:-1])

        reported_symptoms = [
            str(s).strip() for s in (structured.get("reported_symptoms") or []) if str(s).strip()
        ] or [english_text]
        symptom_summary = (structured.get("symptom_summary") or "").strip() or (
            f"You described: {english_text}."
        )
        possible_explanations = [
            str(e).strip()
            for e in (structured.get("possible_explanations") or [])
            if str(e).strip()
        ] or [
            "Mild symptoms can occur with several common, non-specific conditions, and a medical professional can evaluate your specific situation if needed."
        ]
        general_guidance = self._sanitize_guidance_list(structured.get("general_guidance")) or [
            "Get adequate rest and stay hydrated with water or clear fluids.",
            "Monitor how your symptoms change over time and avoid strenuous activity while unwell.",
            "Consult a qualified doctor or healthcare provider if symptoms persist, worsen, or cause concern.",
        ]
        follow_up_questions = [
            str(q).strip()
            for q in (structured.get("follow_up_questions") or [])
            if str(q).strip()
        ][:3]
        warning_signs = [
            str(w).strip()
            for w in (structured.get("warning_signs") or [])
            if str(w).strip()
        ] or [
            "Difficulty breathing or chest pain",
            "High or persistent fever, confusion, or severe headache with neck stiffness",
            "Inability to keep fluids down or worsening symptoms",
        ]

        urgency = (structured.get("urgency_level") or "low").strip().lower()
        if urgency not in {"low", "moderate", "urgent"}:
            urgency = "low"

        # If Gemini flagged urgent even when regex didn't, enforce urgent-care priority
        if urgency == "urgent":
            follow_up_questions = []
            if not any("112" in g for g in general_guidance):
                general_guidance.insert(
                    0,
                    "Seek immediate medical evaluation or call 112 (in India) / local emergency services.",
                )

        disclaimer = MEDICAL_DISCLAIMER

        history.append({"role": "assistant", "text": symptom_summary})

        if target_code != "en":
            try:
                symptom_summary = translation_service.translate_explanation(symptom_summary, target_code)
                possible_explanations = [
                    translation_service.translate_explanation(p, target_code) for p in possible_explanations
                ]
                general_guidance = [
                    translation_service.translate_explanation(g, target_code) for g in general_guidance
                ]
                follow_up_questions = [
                    translation_service.translate_explanation(q, target_code) for q in follow_up_questions
                ]
                warning_signs = [
                    translation_service.translate_explanation(w, target_code) for w in warning_signs
                ]
                disclaimer = translation_service.translate_explanation(disclaimer, target_code)
            except TranslationServiceError:
                pass

        return {
            "session_id": sid,
            "urgency_level": urgency,
            "reported_symptoms": reported_symptoms,
            "symptom_summary": symptom_summary,
            "possible_explanations": possible_explanations,
            "general_guidance": general_guidance,
            "follow_up_questions": follow_up_questions,
            "warning_signs": warning_signs,
            "medical_disclaimer": disclaimer,
            "language": target_code,
            "language_name": target_name,
        }

    def follow_up(
        self,
        session_id: str,
        reply: str,
        language: str = "en",
    ) -> Dict:
        sid = (session_id or "").strip()
        if not sid or sid not in self._sessions:
            raise FileNotFoundError("Symptom guidance session not found. Please start a new check.")
        return self.analyze(symptoms=reply, language=language, session_id=sid)

    def _call_gemini_symptom_guidance(
        self,
        current_input: str,
        prior_turns: List[Dict[str, str]],
    ) -> Dict:
        history_block = ""
        if prior_turns:
            recent = prior_turns[-6:]
            history_block = "Previous session turns:\n" + "\n".join(
                f"{t['role'].title()}: {t['text']}" for t in recent
            ) + "\n\n"

        prompt = (
            "You are MedEase AI Symptom Guidance, providing safe, general educational health guidance.\n"
            "STRICT RULES:\n"
            "1. Never diagnose a specific disease or assign probabilities.\n"
            "2. Frame possible explanations strictly as broad possibilities, communicating uncertainty.\n"
            "3. Never prescribe medicines, recommend specific drugs, or give dosages.\n"
            "4. Never tell users to start, stop, or change medication.\n"
            "5. Provide low-risk self-care measures (rest, hydration, monitoring, avoiding strenuous activity, seeking evaluation).\n"
            "6. Ask 1-3 relevant follow-up questions ONLY for information not already provided in the session.\n"
            "7. Always list warning signs that warrant prompt medical care (mentioning 112 in India for emergencies).\n"
            "8. Return ONLY valid JSON with keys:\n"
            '   "reported_symptoms": [strings],\n'
            '   "symptom_summary": string,\n'
            '   "possible_explanations": [strings],\n'
            '   "general_guidance": [strings],\n'
            '   "follow_up_questions": [strings],\n'
            '   "warning_signs": [strings],\n'
            '   "urgency_level": "low" | "moderate" | "urgent"\n\n'
            f"{history_block}"
            f"Current user description: {current_input}"
        )
        try:
            client = llm_service._get_client()
            resp = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.2, response_mime_type="application/json"),
            )
            return _extract_json(resp.text or "")
        except (LLMServiceError, genai_errors.APIError, Exception) as exc:
            logger.warning("Gemini symptom guidance fallback used: %s", exc)
            return {}


symptom_guidance_service = SymptomGuidanceService()
