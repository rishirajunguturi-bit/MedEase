import json
import logging
import re
from typing import Dict, List, Optional, Tuple

from google.genai import errors as genai_errors
from google.genai import types

from app.config import settings
from app.services.external_medicine_service import external_medicine_service
from app.services.llm_service import LLMServiceError, llm_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.retrieval_service import retrieval_service
from app.services.translation_service import TranslationServiceError, translation_service
from app.utils.metadata_manager import metadata_manager

logger = logging.getLogger(__name__)

NOT_AVAILABLE = "Not available in the provided information"

ALLOWED_WARNING_CATEGORIES = {
    "Important Warning",
    "Precaution",
    "Possible Side Effect",
    "Interaction",
    "Other Safety Information",
}

WARNING_KEYWORD_PATTERNS: List[Tuple[str, str]] = [
    (r"\b(contraindicat|do not use|must not|never take|fatal|life-threatening|black box|severe allergic|anaphylaxis|lactic acidosis)\b", "Important Warning"),
    (r"\b(warning|caution|precaution|pregnan|breastfeed|nursing|hepatic|renal|liver|kidney|elderly|children|overdose)\b", "Precaution"),
    (r"\b(side effect|adverse|nausea|vomiting|dizziness|rash|drowsiness|headache|diarrhea|gastrointestinal)\b", "Possible Side Effect"),
    (r"\b(interaction|interact|alcohol|warfarin|concomitant|other medicines|other drugs)\b", "Interaction"),
    (r"\b(store|storage|temperature|moisture|light|keep out of reach)\b", "Other Safety Information"),
]


def _extract_json_object(raw_text: str) -> Dict:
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


class MedicineIntelligenceService:
    """
    Provides Automatic Medicine Summary (Feature 1) and
    Automatic Precaution & Warning Highlights (Feature 3),
    strictly grounded in uploaded leaflet chunks or verified external sources.
    """

    @staticmethod
    def _is_fictional(med_info: Dict) -> bool:
        combined = " ".join(
            str(v or "")
            for v in (
                med_info.get("brand_name"),
                med_info.get("medicine_name"),
                med_info.get("manufacturer"),
            )
        ).lower()
        return "fictional" in combined or "test tablets" in combined

    @staticmethod
    def _build_quick_info(med_info: Dict, category: Optional[str] = None) -> Dict[str, str]:
        return {
            "brand_name": (med_info.get("brand_name") or med_info.get("medicine_name") or "").strip() or NOT_AVAILABLE,
            "active_ingredient": (med_info.get("active_ingredient") or "").strip() or NOT_AVAILABLE,
            "strength": (med_info.get("strength") or "").strip() or NOT_AVAILABLE,
            "dosage_form": (med_info.get("dosage_form") or "").strip() or NOT_AVAILABLE,
            "manufacturer": (med_info.get("manufacturer") or "").strip() or NOT_AVAILABLE,
            "medicine_category": (category or "").strip() or NOT_AVAILABLE,
        }

    def generate_medicine_summary(self, document_id: str, language: str = "en", use_cache: bool = True) -> Dict:
        target_code, target_name = translation_service.normalize_language(language)
        meta = metadata_manager.load_metadata(document_id)
        if not meta:
            raise FileNotFoundError(f"Document '{document_id}' not found.")

        cache_path = settings.PROCESSED_DIR / document_id / f"summary_{target_code}.json"
        if use_cache and cache_path.exists():
            try:
                with open(cache_path, "r", encoding="utf-8") as f:
                    cached = json.load(f)
                cached["cached"] = True
                return cached
            except Exception:
                pass

        med_info = meta.get("medicine_identification")
        if not med_info:
            combined = "\n".join(c.get("text", "") for c in meta.get("chunks", [])[:4])
            med_info = medicine_identification_service.identify_from_text(combined)
            metadata_manager.update_medicine_identification(document_id, med_info)

        if med_info.get("needs_confirmation") or med_info.get("identification_status") != "identified":
            msg = med_info.get("confirmation_prompt") or (
                "Medicine identification is uncertain. Please confirm the medicine name, "
                "active ingredient, and strength before generating a summary."
            )
            if target_code != "en":
                try:
                    msg = translation_service.translate_explanation(msg, target_code)
                except TranslationServiceError:
                    pass
            return {
                "document_id": document_id,
                "summary_status": "needs_confirmation",
                "medicine_name": med_info.get("brand_name") or med_info.get("medicine_name") or "Unconfirmed Medicine",
                "summary": msg,
                "detailed_information": None,
                "quick_info": self._build_quick_info(med_info),
                "medicine_identification": med_info,
                "source_origin": "none",
                "sources": [],
                "language": target_code,
                "language_name": target_name,
            }

        med_label = med_info.get("brand_name") or med_info.get("medicine_name") or med_info.get("active_ingredient") or "this medicine"

        # 1. Try uploaded leaflet retrieval first
        leaflet_chunks: List[Dict] = []
        try:
            retrieval_service._ensure_index_ready(document_id)
            retrieval = retrieval_service.search(
                document_id=document_id,
                question=f"What is {med_label} used for, its active ingredient, purpose, and overview?",
                top_k=5,
            )
            if retrieval.get("search_status") == "success":
                leaflet_chunks = retrieval.get("results", [])
        except Exception as exc:
            logger.info("Leaflet summary retrieval skipped for %s: %s", document_id, exc)

        summary_text = ""
        detailed_info = ""
        category = ""
        source_origin = "none"
        sources: List[Dict] = []

        if leaflet_chunks:
            res = self._summarize_from_leaflet_chunks(med_info, leaflet_chunks)
            if res.get("supported") and res.get("summary"):
                summary_text = res["summary"]
                detailed_info = res.get("detailed_information") or ""
                category = res.get("medicine_category") or ""
                source_origin = "uploaded_leaflet"
                valid_ids = {c["chunk_id"] for c in leaflet_chunks}
                used_ids = [cid for cid in res.get("supporting_chunk_ids", []) if cid in valid_ids]
                if not used_ids:
                    used_ids = [leaflet_chunks[0]["chunk_id"]]
                for c in leaflet_chunks:
                    if c["chunk_id"] in used_ids:
                        sources.append({
                            "source_type": "leaflet",
                            "source_title": "Uploaded Medicine Leaflet",
                            "page_number": c["page_number"],
                            "section_name": c.get("section_name"),
                            "extraction_method": c.get("extraction_method"),
                            "text": c["text"],
                        })

        # 2. Fall back to verified external sources when leaflet lacks purpose/uses
        if not summary_text and not self._is_fictional(med_info):
            ext = external_medicine_service.search_external_medicine_info(
                question=(
                    f"Provide a brief 2-3 sentence overview of {med_label} "
                    f"(active ingredient: {med_info.get('active_ingredient') or 'unknown'}, "
                    f"strength: {med_info.get('strength') or 'unknown'}), including its general category and documented uses."
                ),
                medicine_name=med_info.get("brand_name") or med_info.get("medicine_name"),
                active_ingredient=med_info.get("active_ingredient"),
                strength=med_info.get("strength"),
                manufacturer=med_info.get("manufacturer"),
            )
            if ext.get("status") == "success" and ext.get("sources"):
                raw_ans = (ext.get("answer") or "").strip()
                polished = self._condense_external_summary(med_info, raw_ans)
                summary_text = polished.get("summary") or raw_ans
                detailed_info = polished.get("detailed_information") or raw_ans
                category = polished.get("medicine_category") or ""
                source_origin = "external_medical_info"
                sources = ext["sources"]

        if not summary_text:
            summary_text = (
                f"{med_label} was identified from your uploaded document, but sufficient verified "
                "information about its uses was not found in the uploaded text or external medical sources."
            )
            status_val = "unavailable"
        else:
            status_val = "success"

        if target_code != "en":
            try:
                summary_text = translation_service.translate_explanation(summary_text, target_code)
                if detailed_info:
                    detailed_info = translation_service.translate_explanation(detailed_info, target_code)
                if category:
                    category = translation_service.translate_explanation(category, target_code)
            except TranslationServiceError:
                pass

        result_payload = {
            "document_id": document_id,
            "summary_status": status_val,
            "medicine_name": med_label,
            "summary": summary_text,
            "detailed_information": detailed_info or None,
            "quick_info": self._build_quick_info(med_info, category=category),
            "medicine_identification": med_info,
            "source_origin": source_origin,
            "sources": sources,
            "language": target_code,
            "language_name": target_name,
        }
        try:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(result_payload, f, ensure_ascii=False, indent=2)
        except Exception:
            pass
        return result_payload

    def _summarize_from_leaflet_chunks(self, med_info: Dict, chunks: List[Dict]) -> Dict:
        context = "\n\n".join(
            f"[Chunk {c['chunk_id']} | Page {c['page_number']}]\n{c['text']}"
            for c in chunks
        )
        prompt = (
            "Generate a concise 2-3 sentence Medicine Overview strictly from the leaflet passages below.\n"
            "Rules:\n"
            "- Cover medicine name, active ingredient (if stated), general purpose/uses (if stated), and important context.\n"
            "- Never invent missing uses, ingredients, or strengths.\n"
            "- Do not infer purpose from the brand name alone.\n"
            "- Return ONLY valid JSON with keys:\n"
            '  "supported": true/false,\n'
            '  "summary": "2-3 sentence plain-language overview",\n'
            '  "detailed_information": "concise bulleted details grounded in the passages",\n'
            '  "medicine_category": "pharmacological/therapeutic category ONLY if explicitly supported, else empty string",\n'
            '  "supporting_chunk_ids": ["chunk_id"]\n\n'
            f"Identified Packaging: {json.dumps(med_info)}\n\n"
            f"Leaflet Passages:\n{context}"
        )
        try:
            client = llm_service._get_client()
            resp = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.1, response_mime_type="application/json"),
            )
            parsed = _extract_json_object(resp.text or "")
            return parsed if isinstance(parsed, dict) else {"supported": False}
        except (LLMServiceError, genai_errors.APIError, Exception) as exc:
            logger.warning("Gemini leaflet summary failed: %s", exc)
            return {"supported": False}

    def _condense_external_summary(self, med_info: Dict, raw_answer: str) -> Dict:
        prompt = (
            "Condense the verified external medicine text below into a clear 2-3 sentence overview.\n"
            "Rules:\n"
            "- Do not add any facts not present in the provided text.\n"
            "- Never prescribe or recommend dosages.\n"
            "- Return ONLY valid JSON with keys:\n"
            '  "summary": "2-3 sentence plain-language overview",\n'
            '  "detailed_information": "concise bulleted summary of key documented points",\n'
            '  "medicine_category": "category if stated in the text, else empty string"\n\n'
            f"Identified Medicine: {json.dumps(med_info)}\n\n"
            f"Verified External Text:\n{raw_answer}"
        )
        try:
            client = llm_service._get_client()
            resp = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.1, response_mime_type="application/json"),
            )
            parsed = _extract_json_object(resp.text or "")
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}

    # ------------------------------------------------------------------
    # Feature 3: Automatic Precaution & Warning Highlights
    # ------------------------------------------------------------------
    @staticmethod
    def _classify_chunk_rule_based(text: str) -> Optional[str]:
        for pattern, category in WARNING_KEYWORD_PATTERNS:
            if re.search(pattern, text, re.IGNORECASE):
                return category
        return None

    def extract_document_warnings(self, document_id: str, language: str = "en", use_cache: bool = True) -> Dict:
        target_code, target_name = translation_service.normalize_language(language)
        meta = metadata_manager.load_metadata(document_id)
        if not meta:
            raise FileNotFoundError(f"Document '{document_id}' not found.")

        cache_path = settings.PROCESSED_DIR / document_id / f"warnings_{target_code}.json"
        if use_cache and cache_path.exists():
            try:
                with open(cache_path, "r", encoding="utf-8") as f:
                    cached = json.load(f)
                cached["cached"] = True
                return cached
            except Exception:
                pass

        chunks: List[Dict] = meta.get("chunks", [])
        if not chunks:
            return {
                "document_id": document_id,
                "warnings_status": "none_found",
                "message": "No readable text chunks were found in this document.",
                "warnings": [],
                "total_warnings": 0,
                "language": target_code,
                "language_name": target_name,
            }

        candidate_chunks: List[Tuple[Dict, str]] = []
        for chunk in chunks:
            text = chunk.get("text", "")
            cat = self._classify_chunk_rule_based(text)
            if cat:
                candidate_chunks.append((chunk, cat))

        if not candidate_chunks:
            return {
                "document_id": document_id,
                "warnings_status": "none_found",
                "message": "No warning, precaution, contraindication, side effect, or interaction sections were identified in the uploaded document.",
                "warnings": [],
                "total_warnings": 0,
                "language": target_code,
                "language_name": target_name,
            }

        chunk_lookup = {c["chunk_id"]: (c, cat) for c, cat in candidate_chunks[:12]}
        extracted_items = self._extract_warnings_with_gemini(list(chunk_lookup.values()))

        if not extracted_items:
            # Deterministic grounded fallback using exact matched chunks
            extracted_items = []
            for chunk, cat in candidate_chunks[:8]:
                extracted_items.append({
                    "chunk_id": chunk["chunk_id"],
                    "category": cat,
                    "section_name": chunk.get("section_name") or cat,
                    "simplified_explanation": chunk["text"].strip(),
                })

        final_warnings: List[Dict] = []
        for idx, item in enumerate(extracted_items, start=1):
            cid = item.get("chunk_id")
            if cid not in chunk_lookup:
                continue
            orig_chunk, default_cat = chunk_lookup[cid]
            cat = item.get("category")
            if cat not in ALLOWED_WARNING_CATEGORIES:
                cat = default_cat
            simplified = (item.get("simplified_explanation") or orig_chunk["text"]).strip()
            if target_code != "en":
                try:
                    simplified = translation_service.translate_explanation(simplified, target_code)
                except TranslationServiceError:
                    pass
            final_warnings.append({
                "warning_id": f"warn_{idx:03d}",
                "document_id": document_id,
                "chunk_id": cid,
                "category": cat,
                "section_name": item.get("section_name") or orig_chunk.get("section_name") or cat,
                "simplified_explanation": simplified,
                "original_text": orig_chunk["text"],
                "page_number": orig_chunk["page_number"],
                "extraction_method": orig_chunk.get("extraction_method", "PDF_TEXT"),
            })

        result_payload = {
            "document_id": document_id,
            "warnings_status": "success" if final_warnings else "none_found",
            "message": (
                f"Extracted {len(final_warnings)} grounded safety highlight(s) from the uploaded document."
                if final_warnings
                else "No warning sections could be verified in the uploaded document."
            ),
            "warnings": final_warnings,
            "total_warnings": len(final_warnings),
            "language": target_code,
            "language_name": target_name,
        }
        try:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(result_payload, f, ensure_ascii=False, indent=2)
        except Exception:
            pass
        return result_payload

    def _extract_warnings_with_gemini(self, candidate_pairs: List[Tuple[Dict, str]]) -> List[Dict]:
        context = "\n\n".join(
            f"[Chunk {c['chunk_id']} | Page {c['page_number']} | Suggested: {cat}]\n{c['text']}"
            for c, cat in candidate_pairs
        )
        prompt = (
            "Extract important warnings, contraindications, precautions, side effects, interactions, "
            "pregnancy/allergy/overdose/storage notices strictly from the leaflet passages below.\n"
            "Rules:\n"
            "- Only extract warnings explicitly present in the passages.\n"
            "- Preserve the original medical meaning accurately.\n"
            "- Classify each item into ONLY one of: "
            '"Important Warning", "Precaution", "Possible Side Effect", "Interaction", "Other Safety Information".\n'
            "- Return ONLY valid JSON with key \"warnings\": array of objects with:\n"
            '  "chunk_id", "category", "section_name", "simplified_explanation"\n\n'
            f"Passages:\n{context}"
        )
        try:
            client = llm_service._get_client()
            resp = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.1, response_mime_type="application/json"),
            )
            parsed = _extract_json_object(resp.text or "")
            items = parsed.get("warnings")
            return items if isinstance(items, list) else []
        except Exception as exc:
            logger.warning("Gemini warning extraction failed, using deterministic fallback: %s", exc)
            return []


medicine_intelligence_service = MedicineIntelligenceService()
