import logging
import re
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
9. If the user's question is unrelated to the identified medicine or healthcare (e.g., general trivia, weather, coding, sports), politely state that you can only answer questions about the medicine and do not dump unrelated medicine details.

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
                        "title": title,
                        "source_title": title,
                        "organization": domain,
                        "url": uri,
                        "source_category": "Verified Web Medical Source",
                        "retrieval_status": "verified",
                        "retrieval_date": retrieval_date,
                    }
                )
        return sources

    @staticmethod
    def _fetch_openfda_label(term: str) -> Optional[Dict]:
        """Fetch an official drug label from OpenFDA by generic name."""
        candidates = []
        clean = term.strip()
        if clean.lower() == "paracetamol":
            candidates.append("acetaminophen")
        else:
            candidates.append(clean)
            first_word = clean.split()[0]
            if first_word.lower() != clean.lower():
                candidates.append(first_word)

        with httpx.Client(timeout=10.0) as http_client:
            for candidate in candidates:
                api_url = (
                    f"https://api.fda.gov/drug/label.json"
                    f'?search=openfda.generic_name:"{quote_plus(candidate)}"&limit=1'
                )
                try:
                    resp = http_client.get(api_url)
                    if resp.status_code == 200:
                        results = resp.json().get("results") or []
                        if results:
                            return results[0]
                except Exception as exc:
                    logger.warning("OpenFDA request failed for %s: %s", candidate, exc)
        return None

    def _search_openfda_fallback(
        self,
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

        label = self._fetch_openfda_label(term)
        if not label:
            return None

        q_lower = question.lower()
        sections: List[str] = []
        section_label = "General Information"

        if re.search(r"\b(side effects?|adverse|reactions?)\b", q_lower):
            section_label = "Possible Side Effects"
            sections.extend(label.get("adverse_reactions") or [])
            sections.extend(label.get("when_using") or [])
            sections.extend(label.get("stop_use") or [])
        elif re.search(r"\b(dosage|dose|directions?|how to take|how much|how many)\b", q_lower):
            section_label = "Dosage & Directions"
            sections.extend(label.get("dosage_and_administration") or [])
            sections.extend(label.get("directions") or [])
        elif re.search(r"\b(warnings?|precautions?|contraindications?|do not|avoid|alcohol|liver)\b", q_lower):
            section_label = "Warnings & Precautions"
            sections.extend(label.get("boxed_warning") or [])
            sections.extend(label.get("warnings") or [])
            sections.extend(label.get("do_not_use") or [])
            sections.extend(label.get("ask_doctor") or [])
        elif re.search(r"\b(interactions?|other medicines?|other drugs?)\b", q_lower):
            section_label = "Drug Interactions"
            sections.extend(label.get("drug_interactions") or [])
            sections.extend(label.get("ask_doctor_or_pharmacist") or [])
        elif re.search(r"\b(pregnan\w*|breast-?feeding|nursing)\b", q_lower):
            section_label = "Pregnancy & Breastfeeding"
            sections.extend(label.get("pregnancy_or_breast_feeding") or [])
            sections.extend(label.get("pregnancy") or [])
        elif re.search(r"\b(store|storage|keep|temperature)\b", q_lower):
            section_label = "Storage Information"
            sections.extend(label.get("storage_and_handling") or [])
        elif re.search(r"\b(uses?|used for|indications?|what is this|treat|purpose|what does it do|help with)\b", q_lower):
            section_label = "Uses & Indications"
            sections.extend(label.get("indications_and_usage") or [])
            sections.extend(label.get("purpose") or [])
        elif re.search(r"\b(overdose|too much|ingredients?|composition|contains?|active|what is in)\b", q_lower):
            section_label = "Composition & Overdose"
            sections.extend(label.get("active_ingredient") or [])
            sections.extend(label.get("overdosage") or [])
            sections.extend(label.get("description") or [])

        if not sections:
            return None

        excerpt = "\n\n".join(str(s).strip() for s in sections[:2] if str(s).strip())[:1600]
        if not excerpt:
            return None

        # Try summarizing the specific FDA section with Gemini for a clean patient-friendly answer
        summarized_answer = None
        try:
            client = self._get_client()
            resp = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=(
                    f"Medicine: {medicine_name or active_ingredient}\n"
                    f"User Question: {question}\n"
                    f"Official FDA Section ({section_label}):\n{excerpt}\n\n"
                    "Explain the answer to the user's question in simple, clear bullet points "
                    "using ONLY the official FDA section above. Do not invent facts or personalized dosages."
                ),
                config=types.GenerateContentConfig(temperature=0.2),
            )
            summarized_answer = (getattr(resp, "text", None) or "").strip() or None
        except Exception as exc:
            logger.info("Gemini summarization skipped for OpenFDA excerpt (%s); returning direct excerpt.", exc)

        brand = (label.get("openfda", {}).get("brand_name") or [term])[0]
        set_id = label.get("set_id")
        ref_url = (
            f"https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid={set_id}"
            if set_id
            else "https://open.fda.gov/apis/drug/label/"
        )

        final_answer = (
            summarized_answer
            if summarized_answer
            else (
                f"**{section_label}** (US FDA product-label information for {active_ingredient or brand}):\n\n"
                f"{excerpt}\n\n"
                "Always consult a qualified doctor or pharmacist before making medication decisions."
            )
        )
        if summarized_answer and "us fda" not in final_answer.lower():
            final_answer += "\n\n*Source note: Based on US FDA product-label information (openFDA/DailyMed).*"

        return {
            "status": "success",
            "answer": final_answer,
            "sources": [
                {
                    "source_type": "external",
                    "title": f"US FDA Drug Label ({section_label}) — {brand}",
                    "source_title": f"US FDA Drug Label ({section_label}) — {brand}",
                    "organization": "U.S. Food and Drug Administration (openFDA)",
                    "url": ref_url,
                    "source_category": "US Regulatory Drug Label (openFDA)",
                    "retrieval_status": "verified",
                    "retrieval_date": datetime.now(timezone.utc).date().isoformat(),
                }
            ],
            "source_verified": True,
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
            cached_copy = dict(self._cache[cache_key])
            cached_copy["cached"] = True
            return cached_copy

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

        # Stage A Task 3: Never classify an external response as verified without valid supporting sources
        if not answer_text or not sources:
            logger.warning(
                "Gemini external search returned no verifiable sources (answer_len=%d, sources=%d); trying OpenFDA fallback.",
                len(answer_text),
                len(sources),
            )
            fallback = self._search_openfda_fallback(question, active_ingredient, medicine_name)
            if fallback and fallback.get("sources"):
                self._cache[cache_key] = fallback
                return fallback
            return {
                "status": "unavailable",
                "source_verified": False,
                "answer": (
                    "Reliable, verifiable external medical sources could not be confirmed for this query. "
                    "Please consult a qualified doctor or pharmacist."
                ),
                "sources": [],
            }

        result = {
            "status": "success",
            "source_verified": True,
            "answer": answer_text,
            "sources": sources,
        }
        self._cache[cache_key] = result
        return result


external_medicine_service = ExternalMedicineService()
