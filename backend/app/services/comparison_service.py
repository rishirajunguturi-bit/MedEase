import logging
from typing import Dict, List, Optional, Tuple

from app.services.external_medicine_service import external_medicine_service
from app.services.llm_service import llm_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.retrieval_service import retrieval_service
from app.services.translation_service import TranslationServiceError, translation_service
from app.utils.metadata_manager import metadata_manager

logger = logging.getLogger(__name__)

NOT_AVAILABLE = "Not available in the retrieved sources"


class ComparisonService:
    """
    Compares two verified medicines side-by-side across 9 clinical/packaging parameters
    using each medicine's uploaded leaflet or verified external sources.
    Never recommends one medicine over another.
    """

    @staticmethod
    def _is_fictional(med_info: Dict) -> bool:
        combined = " ".join(
            str(v or "")
            for v in (med_info.get("brand_name"), med_info.get("medicine_name"), med_info.get("manufacturer"))
        ).lower()
        return "fictional" in combined or "test tablets" in combined

    @staticmethod
    def _load_or_identify(document_id: str) -> Tuple[Dict, Dict]:
        retrieval_service._ensure_index_ready(document_id)
        meta = metadata_manager.load_metadata(document_id)
        if not meta:
            raise FileNotFoundError(f"Document '{document_id}' not found.")
        med_info = meta.get("medicine_identification")
        if not med_info:
            combined = "\n".join(c.get("text", "") for c in meta.get("chunks", [])[:4])
            med_info = medicine_identification_service.identify_from_text(combined)
            metadata_manager.update_medicine_identification(document_id, med_info)
        return meta, med_info

    def _gather_topic_for_doc(
        self,
        document_id: str,
        med_info: Dict,
        question: str,
    ) -> Tuple[str, List[Dict]]:
        """Retrieve a concise, evidence-grounded summary for one comparison parameter."""
        try:
            retrieval = retrieval_service.search(document_id=document_id, question=question, top_k=3)
            results = retrieval.get("results", [])
            if retrieval.get("search_status") == "success" and results:
                structured = llm_service.generate_structured_answer(
                    question=question,
                    retrieved_chunks=results,
                    medicine_name=med_info.get("brand_name") or med_info.get("medicine_name"),
                )
                if structured.get("answer_supported") and structured.get("answer"):
                    srcs = [
                        {
                            "source_type": "leaflet",
                            "source_title": "Uploaded Medicine Leaflet",
                            "page_number": r["page_number"],
                            "section_name": r.get("section_name"),
                        }
                        for r in results
                        if r["chunk_id"] in set(structured.get("supporting_chunk_ids") or [])
                    ]
                    return structured["answer"], srcs
        except Exception as exc:
            logger.info("Leaflet retrieval fallback for %s (%s): %s", document_id, question, exc)

        if self._is_fictional(med_info):
            return NOT_AVAILABLE, []

        ext = external_medicine_service.search_external_medicine_info(
            question=question,
            medicine_name=med_info.get("brand_name") or med_info.get("medicine_name"),
            active_ingredient=med_info.get("active_ingredient"),
            strength=med_info.get("strength"),
            manufacturer=med_info.get("manufacturer"),
        )
        if ext.get("status") == "success" and ext.get("sources"):
            return ext["answer"], ext["sources"]
        return NOT_AVAILABLE, []

    def _build_medicine_profile(self, document_id: str, med_info: Dict) -> Tuple[Dict, List[Dict]]:
        topics = {
            "uses": "What is this medicine used for?",
            "side_effects": "What are the possible side effects?",
            "warnings_and_precautions": "What warnings and precautions should I know?",
            "interactions": "What are the known drug interactions?",
        }

        profile = {
            "document_id": document_id,
            "brand_name": med_info.get("brand_name") or med_info.get("medicine_name") or NOT_AVAILABLE,
            "active_ingredient": med_info.get("active_ingredient") or NOT_AVAILABLE,
            "strength": med_info.get("strength") or NOT_AVAILABLE,
            "dosage_form": med_info.get("dosage_form") or NOT_AVAILABLE,
            "manufacturer": med_info.get("manufacturer") or NOT_AVAILABLE,
        }

        all_sources: List[Dict] = []
        seen_keys = set()
        for key, q in topics.items():
            ans, srcs = self._gather_topic_for_doc(document_id, med_info, q)
            profile[key] = ans or NOT_AVAILABLE
            for s in srcs:
                dedup = f"{s.get('source_type')}::{s.get('url') or s.get('page_number')}"
                if dedup not in seen_keys:
                    seen_keys.add(dedup)
                    all_sources.append(s)

        return profile, all_sources

    @staticmethod
    def _summarize_differences(med_a: Dict, med_b: Dict) -> List[str]:
        notes: List[str] = []
        ing_a = (med_a.get("active_ingredient") or "").strip().lower()
        ing_b = (med_b.get("active_ingredient") or "").strip().lower()
        str_a = (med_a.get("strength") or "").strip()
        str_b = (med_b.get("strength") or "").strip()

        if ing_a and ing_b and ing_a != NOT_AVAILABLE.lower() and ing_b != NOT_AVAILABLE.lower():
            if ing_a == ing_b:
                notes.append(
                    f"Both medicines contain the same active ingredient ({med_a['active_ingredient']})."
                )
            else:
                notes.append(
                    f"Different active ingredients: {med_a['active_ingredient']} vs. {med_b['active_ingredient']}. "
                    "They are not interchangeable without medical advice."
                )
        if str_a and str_b and str_a != NOT_AVAILABLE and str_b != NOT_AVAILABLE:
            if str_a.lower() != str_b.lower():
                notes.append(f"Different strengths: {str_a} vs. {str_b}.")
            else:
                notes.append(f"Same strength: {str_a}.")

        notes.append(
            "This comparison is for educational reference only and does not recommend either medicine. "
            "Consult a qualified doctor or pharmacist before choosing or switching medications."
        )
        return notes

    def compare_documents(
        self,
        document_id_a: str,
        document_id_b: str,
        language: str = "en",
    ) -> Dict:
        if document_id_a.strip() == document_id_b.strip():
            raise ValueError("Please select two different medicine documents to compare.")

        target_code, target_name = translation_service.normalize_language(language)

        _, med_a = self._load_or_identify(document_id_a)
        _, med_b = self._load_or_identify(document_id_b)

        # Require verified identities before comparing
        unconfirmed = []
        if med_a.get("needs_confirmation") or med_a.get("identification_status") != "identified":
            unconfirmed.append("Medicine A")
        if med_b.get("needs_confirmation") or med_b.get("identification_status") != "identified":
            unconfirmed.append("Medicine B")

        if unconfirmed:
            msg = (
                f"Please confirm the medicine name, active ingredient, and strength for "
                f"{' and '.join(unconfirmed)} before comparing."
            )
            return {
                "comparison_status": "needs_confirmation",
                "message": msg,
                "language": target_code,
                "language_name": target_name,
                "medicine_a": med_a,
                "medicine_b": med_b,
                "differences": [],
                "sources_a": [],
                "sources_b": [],
            }

        profile_a, sources_a = self._build_medicine_profile(document_id_a, med_a)
        profile_b, sources_b = self._build_medicine_profile(document_id_b, med_b)
        differences = self._summarize_differences(profile_a, profile_b)

        if target_code != "en":
            try:
                for prof in (profile_a, profile_b):
                    for field in ("uses", "side_effects", "warnings_and_precautions", "interactions"):
                        if prof[field] != NOT_AVAILABLE:
                            prof[field] = translation_service.translate_explanation(prof[field], target_code)
                differences = [
                    translation_service.translate_explanation(d, target_code) for d in differences
                ]
            except TranslationServiceError:
                pass

        return {
            "comparison_status": "success",
            "message": "Medicine comparison completed using retrieved sources.",
            "language": target_code,
            "language_name": target_name,
            "medicine_a": profile_a,
            "medicine_b": profile_b,
            "differences": differences,
            "sources_a": sources_a,
            "sources_b": sources_b,
        }


comparison_service = ComparisonService()
