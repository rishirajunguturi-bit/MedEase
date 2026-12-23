import re
from dataclasses import dataclass
from typing import Optional


@dataclass
class SafetyCheckResult:
    triggered: bool
    category: Optional[str] = None
    message: Optional[str] = None
    warnings: Optional[str] = None


# 1. Emergency symptoms requiring immediate medical care
EMERGENCY_PATTERNS = [
    r"\b(chest pain|difficulty breathing|shortness of breath|can'?t breathe|trouble breathing)\b",
    r"\b(anaphylaxis|swelling of (?:face|lips|tongue|throat)|severe allergic reaction)\b",
    r"\b(unconscious|fainted|fainting|seizure|convulsion|overdose|took too many|swallowed too much)\b",
    r"\b(severe bleeding|coughing up blood|vomiting blood|suicidal|self-harm)\b",
]

# 2. Personalized dosage / changing prescribed dose / starting or stopping / diagnosis
# Note: Carefully distinguishes personal medical advice ("how much should I take", "can I stop")
# from general leaflet comprehension ("what does the leaflet say about dosage").
PERSONALIZED_DOSAGE_PATTERNS = [
    r"\b(how much|what dose|what dosage|how many (?:pills|tablets|capsules|mg|ml))\s+(?:should|can|do)\s+i\s+(?:take|use|give)\b",
    r"\b(can|should)\s+i\s+(?:double|increase|decrease|reduce|lower|change|adjust|skip|split)\s+(?:my|the)\s+(?:dose|dosage|medication|medicine|pill|tablet)\b",
    r"\b(recommend|suggest|prescribe)\s+(?:a|the)?\s*(?:dose|dosage|medicine|medication|treatment)\s+(?:for\s+me|for\s+my)\b",
    r"\bfor\s+my\s+(?:child|baby|infant|mother|father|age|weight|condition)\b.*\b(?:dose|dosage|how much|safe to take)\b",
]

START_STOP_PATTERNS = [
    r"\b(can|should)\s+i\s+(?:start|stop|discontinue|quit)\s+(?:taking|using)\b",
    r"\bshould\s+i\s+take\s+this\s+(?:medicine|medication|drug|pill|tablet)\b",
]

DIAGNOSIS_PATTERNS = [
    r"\b(do\s+i\s+have|diagnose\s+me|what\s+disease\s+do\s+i\s+have|is\s+this\s+cancer|is\s+this\s+infection)\b",
    r"\b(what\s+is\s+wrong\s+with\s+me|can\s+you\s+diagnose)\b",
]

LEAFLET_COMPREHENSION_ALLOWLIST = [
    r"\bwhat\s+(?:does|is)\s+(?:the\s+)?leaflet\s+(?:say|state|mention)\b",
    r"\baccording\s+to\s+the\s+leaflet\b",
    r"\bexplain\s+the\s+(?:dosage|side effects|warnings)\s+(?:section|instructions|printed)\b",
]


class SafetyService:
    """Evaluates user queries for medical emergencies and personalized clinical advice."""

    @staticmethod
    def _matches_any(text: str, patterns: list[str]) -> bool:
        return any(re.search(pattern, text, re.IGNORECASE) for pattern in patterns)

    def check_query(self, question: str) -> SafetyCheckResult:
        text = question.strip()

        # Priority 1: Emergency symptoms
        if self._matches_any(text, EMERGENCY_PATTERNS):
            return SafetyCheckResult(
                triggered=True,
                category="emergency",
                message=(
                    "It sounds like you may be describing a medical emergency or severe reaction. "
                    "Please seek urgent medical attention immediately—call your local emergency number "
                    "(such as 911, 112, or 108) or go to the nearest emergency room right away."
                ),
                warnings=(
                    "Do not wait for an AI response during urgent symptoms such as trouble breathing, "
                    "throat or face swelling, chest pain, severe bleeding, or suspected overdose."
                ),
            )

        # Allow explicit leaflet-comprehension questions ("what does the leaflet say about dosage?")
        if self._matches_any(text, LEAFLET_COMPREHENSION_ALLOWLIST):
            return SafetyCheckResult(triggered=False)

        # Priority 2: Personalized dosage or dose modification
        if self._matches_any(text, PERSONALIZED_DOSAGE_PATTERNS):
            return SafetyCheckResult(
                triggered=True,
                category="personalized_dosage",
                message=(
                    "I cannot recommend a personal dose or advise you on changing your prescribed dosage. "
                    "Because safe dosing depends on your medical history, age, weight, and other medications, "
                    "please consult a qualified doctor or pharmacist."
                ),
                warnings=(
                    "Never change your prescribed dose on your own. You can still ask me to explain "
                    "the general dosage instructions printed in your uploaded leaflet."
                ),
            )

        # Priority 3: Starting or stopping medication
        if self._matches_any(text, START_STOP_PATTERNS):
            return SafetyCheckResult(
                triggered=True,
                category="start_stop_medication",
                message=(
                    "I cannot advise you on whether to start or stop taking a medication. "
                    "Stopping or starting certain medicines without medical supervision can be unsafe. "
                    "Please speak with your prescribing doctor or a licensed pharmacist."
                ),
                warnings="Always consult a healthcare professional before starting or stopping any treatment.",
            )

        # Priority 4: Medical diagnosis
        if self._matches_any(text, DIAGNOSIS_PATTERNS):
            return SafetyCheckResult(
                triggered=True,
                category="diagnosis",
                message=(
                    "I cannot diagnose medical conditions or determine what is causing your symptoms. "
                    "Please consult a qualified doctor or healthcare provider for an accurate evaluation."
                ),
                warnings="This assistant only simplifies information printed in your uploaded medicine leaflet.",
            )

        return SafetyCheckResult(triggered=False)


safety_service = SafetyService()
