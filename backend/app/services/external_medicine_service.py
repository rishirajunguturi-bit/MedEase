import logging
import time
from datetime import datetime, timezone
from typing import Dict, List, Optional
from urllib.parse import quote_plus, urlparse

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import settings

logger = logging.getLogger(__name__)

EXTERNAL_MEDICAL_SYSTEM_PROMPT = """You are a careful medicine information assistant.
Answer the user's question about the identified medicine using ONLY verified information retrieved from Google Search grounding results (prioritizing official package inserts, manufacturer product information, CDSCO / government regulatory authorities, and established clinical references).

STRICT RULES:
1. Do not invent medical information, side effects, interactions, or URLs.
2. Never prescribe medication, recommend personalized dosages, diagnose conditions, or advise starting/stopping/changing medication.
3. Preserve important medical terminology and explain it in simple, beginner-friendly language.
4. If sources disagree, explain the disagreement neutrally.
5. If reliable information cannot be found, explicitly state that.
6. Never interpret the absence of a warning as proof of safety.
7. Direct users to a qualified doctor or pharmacist for individual medical decisions.
8. If the question mentions severe allergic reactions or urgent symptoms, advise immediate emergency medical care.

Keep the answer clear, structured with bullet points where helpful, and easy for patients to understand."""

# Low-trust / commercial / forum domains to deprioritize when extracting citations
LOW_TRUST_DOMAINS = (
    "facebook.com",
    "instagram.com",
    "twitter.com",
    "x.com",
    "reddit.com",
    "quora.com",
    "youtube.com",
    "pinterest.com",
)


class ExternalMedicineService:
    """
    Retrieves external medicine information using Google Gemini with Google Search grounding.
    Caches results per (medicine, question) to avoid unnecessary repeated external searches.
    """

    def __init__(self):
        self._client: genai.Client | None = None
        self._configured_key: str | None = None
        self._cache: Dict[str, Dict] = {}

    def _get_client(self) -> genai.Client:
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key or api_key == "your_gemini_api_key":
            raise RuntimeError("GEMINI_API_KEY is not configured in backend/.env.")
        if self._client is None or self._configured_key != api_key:
            self._client = genai.Client(api_key=api_key)
            self._configured_key = api_key
        return self._client

    @staticmethod
    def _is_valid_source_url(url: str) -> bool:
        if not url:
            return False
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            return False
        host = parsed.netloc.lower()
        return not any(bad in host for bad in LOW_TRUST_DOMAINS)

    @staticmethod
    def _extract_grounding_sources(response) -> List[Dict]:
        """Extract actual verified URLs and titles from Gemini's grounding_metadata."""
        sources: List[Dict] = []
        seen_urls = set()
        retrieval_date = datetime.now(timezone.utc).date().isoformat()

        candidates = getattr(response, "candidates", None) or []
        for candidate in candidates:
            metadata = getattr(candidate, "grounding_metadata", None)
            if not metadata:
                continue
            chunks = getattr(metadata, "grounding_chunks", None) or []
            for chunk in chunks:
                web = getattr(chunk, "web", None)
                if not web:
                    continue
                uri = getattr(web, "uri", "") or ""
                title = getattr(web, "title", "") or "Verified Medical Reference"
                if not ExternalMedicineService._is_valid_source_url(uri):
                    continue
                if uri in seen_urls:
                    continue
                seen_urls.add(uri)

                domain = urlparse(uri).netloc.replace("www.", "")
                sources.append(
                    {
                        "source_type": "external",
                        "source_title": title,
                        "organization": domain,
                        "url": uri,
                        "retrieval_date": retrieval_date,
                    }
                )
        return sources

    @staticmethod
    def _search_openfda_fallback(
        question: str,
        active_ingredient: Optional[str],
        medicine_name: Optional[str],
    ) -> Optional[Dict]:
        """
        Configurable regulatory fallback using the official OpenFDA Drug Label API
        when Gemini Google Search grounding quota is exhausted or unavailable.
        """
        term = (active_ingredient or medicine_name or "").strip()
        if not term:
            return None

        # OpenFDA uses USAN names (e.g. acetaminophen for paracetamol)
        query_term = "acetaminophen" if term.lower() == "paracetamol" else term
        api_url = (
            f"https://api.fda.gov/drug/label.json"
            f"?search=openfda.generic_name:{quote_plus(query_term)}&limit=1"
        )
        try:
            with httpx.Client(timeout=10.0) as http_client:
                resp = http_client.get(api_url)
                if resp.status_code != 200:
                    return None
                payload = resp.json()
        except Exception as exc:
            logger.warning("OpenFDA fallback request failed: %s", exc)
            return None

        results = payload.get("results") or []
        if not results:
            return None

        label = results[0]
        q_lower = question.lower()
        sections: List[str] = []
        if any(k in q_lower for k in ("use", "for", "indication", "treat")):
            sections.extend(label.get("indications_and_usage") or [])
        if any(k in q_lower for k in ("side effect", "reaction", "adverse")):
            sections.extend(label.get("adverse_reactions") or [])
        if any(k in q_lower for k in ("warn", "precaution", "danger", "safe", "alcohol", "liver")):
            sections.extend(label.get("warnings") or label.get("boxed_warning") or [])
        if any(k in q_lower for k in ("interact", "other medicine")):
            sections.extend(label.get("drug_interactions") or [])
        if any(k in q_lower for k in ("store", "storage")):
            sections.extend(label.get("storage_and_handling") or [])

        if not sections:
            sections = (
                label.get("indications_and_usage")
                or label.get("purpose")
                or label.get("warnings")
                or []
            )

        if not sections:
            return None

        excerpt = "\n\n".join(str(s).strip() for s in sections[:2] if str(s).strip())[:1400]
        if not excerpt:
            return None

        brand = (label.get("openfda", {}).get("brand_name") or [term])[0]
        set_id = label.get("set_id")
        ref_url = (
            f"https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid={set_id}"
            if set_id
            else "https://open.fda.gov/apis/drug/label/"
        )

        return {
            "status": "success",
            "answer": (
                f"Based on official FDA drug label information for {active_ingredient or brand}:\n\n"
                f"{excerpt}\n\n"
                "Always consult a qualified doctor or pharmacist before making medication decisions."
            ),
            "sources": [
                {
                    "source_type": "external",
                    "source_title": f"FDA Drug Label — {brand}",
                    "organization": "U.S. Food and Drug Administration (openFDA)",
                    "url": ref_url,
                    "retrieval_date": datetime.now(timezone.utc).date().isoformat(),
                }
            ],
        }

    def search_external_medicine_info(
        self,
        question: str,
        medicine_name: Optional[str] = None,
        active_ingredient: Optional[str] = None,
        strength: Optional[str] = None,
        manufacturer: Optional[str] = None,
    ) -> Dict:
        """
        Query Gemini with Google Search grounding for external medicine information.
        Returns {'status': 'success' | 'unavailable', 'answer': str, 'sources': List[Dict]}.
        """
        identity_parts = [p for p in [medicine_name, active_ingredient, strength, manufacturer] if p]
        if not identity_parts:
            return {
                "status": "unavailable",
                "answer": (
                    "The medicine could not be clearly identified from the uploaded file. "
                    "Please confirm the medicine name or upload a clearer image/leaflet."
                ),
                "sources": [],
            }

        cache_key = f"{'|'.join(identity_parts).lower()}::{question.strip().lower()}"
        if cache_key in self._cache:
            return self._cache[cache_key]

        med_summary = (
            f"Medicine Name: {medicine_name or 'Not specified'}\n"
            f"Active Ingredient: {active_ingredient or 'Not specified'}\n"
            f"Strength: {strength or 'Not specified'}\n"
            f"Manufacturer: {manufacturer or 'Not specified'}"
        )

        search_prompt = (
            f"Identified Medicine Details:\n{med_summary}\n\n"
            f"User Question: {question}\n\n"
            "Search reliable medical, regulatory (such as CDSCO/FDA/NHS/official package inserts), "
            "and manufacturer sources to answer the user's question accurately in simple language."
        )

        client = self._get_client()
        max_attempts = 2
        response = None

        for attempt in range(1, max_attempts + 1):
            try:
                response = client.models.generate_content(
                    model=settings.GEMINI_MODEL,
                    contents=search_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=EXTERNAL_MEDICAL_SYSTEM_PROMPT,
                        tools=[types.Tool(google_search=types.GoogleSearch())],
                        temperature=0.2,
                    ),
                )
                break
            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None) or 502
                if code in (429, 503) and attempt < max_attempts:
                    time.sleep(2)
                    continue
                logger.warning("External Google Search grounding failed (%s): %s", code, exc)
                fallback = self._search_openfda_fallback(question, active_ingredient, medicine_name)
                if fallback:
                    self._cache[cache_key] = fallback
                    return fallback
                return {
                    "status": "unavailable",
                    "answer": (
                        "External medical information retrieval is temporarily unavailable. "
                        "Please consult a qualified doctor or pharmacist."
                    ),
                    "sources": [],
                }
            except Exception as exc:
                logger.warning("External medicine retrieval error: %s", exc)
                fallback = self._search_openfda_fallback(question, active_ingredient, medicine_name)
                if fallback:
                    self._cache[cache_key] = fallback
                    return fallback
                return {
                    "status": "unavailable",
                    "answer": (
                        "External medical information could not be retrieved right now. "
                        "Please consult a qualified doctor or pharmacist."
                    ),
                    "sources": [],
                }

        answer_text = (getattr(response, "text", None) or "").strip()
        sources = self._extract_grounding_sources(response)

        if not answer_text:
            return {
                "status": "unavailable",
                "answer": (
                    "Reliable external information could not be found for this medicine. "
                    "Please consult a qualified doctor or pharmacist."
                ),
                "sources": [],
            }

        result = {
            "status": "success",
            "answer": answer_text,
            "sources": sources,
        }
        self._cache[cache_key] = result
        return result


external_medicine_service = ExternalMedicineService()
