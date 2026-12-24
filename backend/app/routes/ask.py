from typing import List, Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.config import settings
from app.services.external_medicine_service import external_medicine_service
from app.services.llm_service import LLMServiceError, llm_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.retrieval_service import retrieval_service
from app.services.translation_service import TranslationServiceError, translation_service
from app.utils.metadata_manager import metadata_manager

router = APIRouter(prefix="/api", tags=["Hybrid RAG Ask"])

INSUFFICIENT_PHRASES = (
    "not provide enough information",
    "not contain enough information",
    "not provide sufficient information",
    "not contain sufficient information",
    "not enough information",
    "do not mention",
    "does not mention",
    "not mentioned in the",
    "insufficient information",
    "cannot answer this question based on",
)

MEDICINE_TOPIC_REGEX = (
    r"\b(medicine|medication|tablet|capsule|pill|syrup|drug|dose|dosage|take|taking|"
    r"use|uses|used|treat|pain|fever|allergy|side effect|adverse|reaction|warning|"
    r"precaution|interaction|pregnant|pregnancy|breastfeed|nursing|store|storage|"
    r"ingredient|composition|manufacturer|overdose|doctor|pharmacist|symptom|leaflet|"
    r"eat|food|alcohol|sleep|drowsy|children|adult|age|safe|safety|safe to)\b"
)


class AskRequest(BaseModel):
    document_id: str = Field(..., min_length=1, description="Unique ID of the uploaded leaflet.")
    question: str = Field(..., min_length=1, max_length=2000, description="User question.")
    language: str = Field(default="en", description="Target language code: en, te, hi, ta, kn.")
    top_k: int = Field(default=5, ge=1, le=20, description="Number of passages to retrieve.")


class SourceItem(BaseModel):
    chunk_id: str
    page_number: int
    extraction_method: str
    similarity_score: float
    text: str


class InformationSource(BaseModel):
    source_type: str  # "leaflet" | "external"
    source_title: str
    organization: Optional[str] = None
    url: Optional[str] = None
    retrieval_date: Optional[str] = None
    page_number: Optional[int] = None
    extraction_method: Optional[str] = None
    text: Optional[str] = None


class AskResponse(BaseModel):
    document_id: str
    question: str
    translated_question: Optional[str] = None
    language: str
    language_name: str
    answer: str
    english_answer: Optional[str] = None
    translation_fallback: bool = False
    translation_notice: Optional[str] = None
    sources: List[SourceItem]
    information_sources: List[InformationSource]
    answer_status: str  # "success" | "external_success" | "needs_confirmation" | "insufficient_context"
    source_origin: str  # "uploaded_leaflet" | "external_medical_info" | "none"
    model: str


def _is_fictional_test_medicine(med_info: Optional[dict]) -> bool:
    if not med_info:
        return False
    combined = " ".join(
        str(v or "") for v in (med_info.get("medicine_name"), med_info.get("manufacturer"))
    ).lower()
    return "fictional" in combined or "test tablets" in combined


def _get_or_build_identification(document_id: str) -> Optional[dict]:
    meta = metadata_manager.load_metadata(document_id)
    if not meta:
        return None
    if meta.get("medicine_identification"):
        return meta["medicine_identification"]
    combined = "\n".join(c.get("text", "") for c in meta.get("chunks", [])[:4])
    identified = medicine_identification_service.identify_from_text(combined)
    metadata_manager.update_medicine_identification(document_id, identified)
    return identified


def _finalize_multilingual_response(
    document_id: str,
    original_question: str,
    translated_question: str,
    target_code: str,
    target_name: str,
    english_answer: str,
    sources: List[SourceItem],
    information_sources: List[InformationSource],
    answer_status: str,
    source_origin: str,
) -> AskResponse:
    """Translate the generated English answer if target_code != 'en', preserving English fallback."""
    final_answer = english_answer
    translation_fallback = False
    translation_notice = None

    if target_code != "en":
        try:
            final_answer = translation_service.translate_explanation(english_answer, target_code)
        except TranslationServiceError as exc:
            translation_fallback = True
            translation_notice = (
                f"Translation to {target_name} failed ({exc.message}). "
                "Showing the original English explanation."
            )
            final_answer = english_answer

    return AskResponse(
        document_id=document_id,
        question=original_question,
        translated_question=translated_question if translated_question != original_question else None,
        language=target_code,
        language_name=target_name,
        answer=final_answer,
        english_answer=english_answer if target_code != "en" else None,
        translation_fallback=translation_fallback,
        translation_notice=translation_notice,
        sources=sources,
        information_sources=information_sources,
        answer_status=answer_status,
        source_origin=source_origin,
        model=settings.GEMINI_MODEL,
    )


@router.post("/ask", response_model=AskResponse)
async def ask_leaflet(request: AskRequest):
    """
    Phase 5 Multilingual Hybrid RAG endpoint:
    Question -> Language Detection/Translation -> FAISS Retrieval ->
    Gemini Answer Generation (or External Fallback) -> Target Language Translation.
    """
    doc_id = request.document_id.strip()
    original_question = request.question.strip()

    if not doc_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="document_id cannot be empty.")
    if not original_question:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="question cannot be empty.")

    try:
        target_code, target_name = translation_service.normalize_language(request.language)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    detected_q_lang = translation_service.detect_language(original_question)
    try:
        english_question = translation_service.translate_question_to_english(
            original_question, detected_q_lang
        )
    except TranslationServiceError:
        english_question = original_question

    try:
        retrieval = retrieval_service.search(
            document_id=doc_id,
            question=english_question,
            top_k=request.top_k,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc

    retrieved_results = retrieval.get("results", [])
    leaflet_answer = ""
    leaflet_has_answer = False

    if retrieval.get("search_status") == "success" and retrieved_results:
        try:
            leaflet_answer = llm_service.generate_answer(
                question=english_question,
                retrieved_chunks=retrieved_results,
            )
            lower_ans = leaflet_answer.lower()
            leaflet_has_answer = not any(phrase in lower_ans for phrase in INSUFFICIENT_PHRASES)
        except LLMServiceError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    # Case A: Uploaded leaflet directly answers the question
    if leaflet_has_answer:
        sources = [
            SourceItem(
                chunk_id=item["chunk_id"],
                page_number=item["page_number"],
                extraction_method=item["extraction_method"],
                similarity_score=item["similarity_score"],
                text=item["text"],
            )
            for item in retrieved_results
        ]
        info_sources = [
            InformationSource(
                source_type="leaflet",
                source_title="Uploaded Medicine Leaflet",
                page_number=item["page_number"],
                extraction_method=item["extraction_method"],
                text=item["text"],
            )
            for item in retrieved_results
        ]
        return _finalize_multilingual_response(
            document_id=doc_id,
            original_question=original_question,
            translated_question=english_question,
            target_code=target_code,
            target_name=target_name,
            english_answer=leaflet_answer,
            sources=sources,
            information_sources=info_sources,
            answer_status="success",
            source_origin="uploaded_leaflet",
        )

    # Case B: Uploaded document lacks enough information -> check if question is medicine-related
    import re
    med_info = _get_or_build_identification(doc_id)

    med_name_words = []
    if med_info:
        for field in (med_info.get("medicine_name"), med_info.get("active_ingredient")):
            if field:
                med_name_words.extend(w.lower() for w in str(field).split() if len(w) > 2)

    q_lower = english_question.lower()
    is_med_related = bool(re.search(MEDICINE_TOPIC_REGEX, q_lower)) or any(
        w in q_lower for w in med_name_words
    )

    if not is_med_related:
        off_topic_msg = (
            "I am a Medicine Leaflet Assistant. Your question does not appear to be about "
            "this medicine or its leaflet. Please ask about uses, dosage instructions, "
            "side effects, warnings, interactions, or storage."
        )
        return _finalize_multilingual_response(
            document_id=doc_id,
            original_question=original_question,
            translated_question=english_question,
            target_code=target_code,
            target_name=target_name,
            english_answer=off_topic_msg,
            sources=[],
            information_sources=[],
            answer_status="insufficient_context",
            source_origin="none",
        )

    if _is_fictional_test_medicine(med_info):
        fallback_msg = leaflet_answer or (
            "The uploaded medicine leaflet does not provide enough information to answer "
            "that question. Please consult a qualified doctor or pharmacist."
        )
        return _finalize_multilingual_response(
            document_id=doc_id,
            original_question=original_question,
            translated_question=english_question,
            target_code=target_code,
            target_name=target_name,
            english_answer=fallback_msg,
            sources=[],
            information_sources=[],
            answer_status="insufficient_context",
            source_origin="none",
        )

    if not med_info or med_info.get("needs_confirmation"):
        confirm_msg = (
            "Your uploaded document does not contain enough information to answer this question, "
            "and the medicine name/strength could not be confirmed with certainty. "
            "Please confirm the medicine name and strength in the Medicine Identified card "
            "before retrieving external medical information."
        )
        return _finalize_multilingual_response(
            document_id=doc_id,
            original_question=original_question,
            translated_question=english_question,
            target_code=target_code,
            target_name=target_name,
            english_answer=confirm_msg,
            sources=[],
            information_sources=[],
            answer_status="needs_confirmation",
            source_origin="none",
        )

    external_res = external_medicine_service.search_external_medicine_info(
        question=english_question,
        medicine_name=med_info.get("medicine_name"),
        active_ingredient=med_info.get("active_ingredient"),
        strength=med_info.get("strength"),
        manufacturer=med_info.get("manufacturer"),
    )

    if external_res["status"] != "success":
        return _finalize_multilingual_response(
            document_id=doc_id,
            original_question=original_question,
            translated_question=english_question,
            target_code=target_code,
            target_name=target_name,
            english_answer=external_res["answer"],
            sources=[],
            information_sources=[],
            answer_status="insufficient_context",
            source_origin="none",
        )

    ext_info_sources = [
        InformationSource(
            source_type="external",
            source_title=src["source_title"],
            organization=src["organization"],
            url=src["url"],
            retrieval_date=src["retrieval_date"],
        )
        for src in external_res.get("sources", [])
    ]

    return _finalize_multilingual_response(
        document_id=doc_id,
        original_question=original_question,
        translated_question=english_question,
        target_code=target_code,
        target_name=target_name,
        english_answer=external_res["answer"],
        sources=[],
        information_sources=ext_info_sources,
        answer_status="external_success",
        source_origin="external_medical_info",
    )
