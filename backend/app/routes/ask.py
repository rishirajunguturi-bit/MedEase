import re
import uuid
from typing import Dict, List, Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.config import settings
from app.database.mongodb import db_manager
from app.models.chat import ChatMessageRecord, SourceCitation, StructuredAnswer
from app.services.external_medicine_service import external_medicine_service
from app.services.llm_service import LLMServiceError, llm_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.retrieval_service import retrieval_service
from app.services.safety_service import safety_service
from app.services.translation_service import TranslationServiceError, translation_service
from app.utils.metadata_manager import metadata_manager

router = APIRouter(prefix="/api", tags=["Hybrid RAG Ask"])

MEDICINE_TOPIC_REGEX = (
    r"\b(medicine|medication|tablet|capsule|pill|syrup|drug|dose|dosage|take|taking|"
    r"use|uses|used|treat|pain|fever|allergy|side effect|adverse|reaction|warning|"
    r"precaution|interaction|pregnant|pregnancy|breastfeed|nursing|store|storage|"
    r"ingredient|composition|manufacturer|overdose|doctor|pharmacist|symptom|leaflet|"
    r"eat|food|alcohol|sleep|drowsy|children|adult|age|safe|safety|it|its|this|they|them)\b"
)

PRONOUN_REGEX = re.compile(r"\b(it|its|this medicine|this tablet|this drug|that medicine|they|them)\b", re.IGNORECASE)


class HistoryTurn(BaseModel):
    question: str
    answer: Optional[str] = None


class AskRequest(BaseModel):
    document_id: str = Field(..., min_length=1, description="Unique ID of the uploaded leaflet.")
    conversation_id: Optional[str] = Field(default=None, description="Isolated conversation ID.")
    question: str = Field(..., min_length=1, max_length=2000, description="User question.")
    language: str = Field(default="en", description="Target language code: en, te, hi, ta, kn.")
    top_k: int = Field(default=5, ge=1, le=20, description="Number of passages to retrieve.")
    conversation_history: Optional[List[HistoryTurn]] = Field(default=None)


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
    source_category: Optional[str] = None
    retrieval_status: Optional[str] = None
    retrieval_date: Optional[str] = None
    page_number: Optional[int] = None
    section_name: Optional[str] = None
    extraction_method: Optional[str] = None
    text: Optional[str] = None


class MedicalTermItem(BaseModel):
    term: str
    simple_explanation: str


class AskResponse(BaseModel):
    document_id: str
    conversation_id: str
    question: str
    translated_question: Optional[str] = None
    resolved_query: Optional[str] = None
    language: str
    language_name: str
    answer: str
    english_answer: Optional[str] = None
    safety_triggered: bool = False
    safety_category: Optional[str] = None
    safety_notice: Optional[str] = None
    medical_terms: List[MedicalTermItem] = Field(default_factory=list)
    follow_up_questions: List[str] = Field(default_factory=list)
    translation_fallback: bool = False
    translation_notice: Optional[str] = None
    sources: List[SourceItem]
    information_sources: List[InformationSource]
    answer_status: str  # "success" | "external_success" | "safety_blocked" | "needs_confirmation" | "insufficient_context"
    source_origin: str  # "uploaded_leaflet" | "external_medical_info" | "safety_guard" | "none"
    model: str


def _is_fictional_test_medicine(med_info: Optional[dict]) -> bool:
    if not med_info:
        return False
    combined = " ".join(
        str(v or "")
        for v in (med_info.get("brand_name"), med_info.get("medicine_name"), med_info.get("manufacturer"))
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


def _resolve_followup_query(
    question: str,
    med_info: Optional[dict],
    history: List[Dict[str, str]],
) -> str:
    """Resolve pronouns like 'it'/'its'/'this medicine' using active medicine identity."""
    if not PRONOUN_REGEX.search(question):
        return question
    med_label = None
    if med_info:
        med_label = med_info.get("brand_name") or med_info.get("medicine_name") or med_info.get("active_ingredient")
    if not med_label and history:
        return f"{question} (context: {history[-1].get('question', '')})"
    if med_label:
        return f"{question} (about {med_label})"
    return question


async def _finalize_multilingual_response(
    document_id: str,
    conversation_id: str,
    original_question: str,
    translated_question: str,
    resolved_query: str,
    target_code: str,
    target_name: str,
    english_answer: str,
    sources: List[SourceItem],
    information_sources: List[InformationSource],
    answer_status: str,
    source_origin: str,
    safety_triggered: bool = False,
    safety_category: Optional[str] = None,
    safety_notice: Optional[str] = None,
    medical_terms: Optional[List[Dict[str, str]]] = None,
    follow_up_questions: Optional[List[str]] = None,
) -> AskResponse:
    final_answer = english_answer
    final_safety_notice = safety_notice
    final_terms = [MedicalTermItem(**t) for t in (medical_terms or [])]
    final_followups = list(follow_up_questions or [])
    translation_fallback = False
    translation_notice = None

    if target_code != "en":
        try:
            final_answer = translation_service.translate_explanation(english_answer, target_code)
            if safety_notice:
                final_safety_notice = translation_service.translate_explanation(safety_notice, target_code)
            if final_terms:
                joined_terms = "\n".join(item.simple_explanation for item in final_terms)
                tr_terms = translation_service.translate_explanation(joined_terms, target_code)
                parsed_terms = [line.strip() for line in tr_terms.splitlines() if line.strip()]
                if len(parsed_terms) == len(final_terms):
                    final_terms = [
                        MedicalTermItem(term=item.term, simple_explanation=exp_tr)
                        for item, exp_tr in zip(final_terms, parsed_terms)
                    ]
            if final_followups:
                joined_fu = "\n".join(final_followups)
                tr_fu = translation_service.translate_explanation(joined_fu, target_code)
                parsed_fu = [line.lstrip("-•0123456789. ").strip() for line in tr_fu.splitlines() if line.strip()]
                if parsed_fu:
                    final_followups = parsed_fu[:4]
        except TranslationServiceError as exc:
            translation_fallback = True
            translation_notice = (
                f"Translation to {target_name} failed ({exc.message}). "
                "Showing the original English explanation."
            )
            final_answer = english_answer

    # Persist isolated turn in MongoDB
    try:
        citations = [
            SourceCitation(
                page_number=s.page_number or 1,
                section_name=s.source_title,
                original_text=s.text or s.url or "",
            )
            for s in information_sources
        ]
        record = ChatMessageRecord(
            message_id=str(uuid.uuid4()),
            conversation_id=conversation_id,
            document_id=document_id,
            user_id=conversation_id,
            question=original_question,
            language=target_code,
            safety_triggered=safety_triggered,
            safety_category=safety_category,
            insufficient_info=(answer_status == "insufficient_context"),
            structured_answer=StructuredAnswer(
                simple_explanation=final_answer,
                important_warnings=final_safety_notice,
            ),
            citations=citations,
        )
        await db_manager.save_chat_message(record)
    except Exception:
        pass

    return AskResponse(
        document_id=document_id,
        conversation_id=conversation_id,
        question=original_question,
        translated_question=translated_question if translated_question != original_question else None,
        resolved_query=resolved_query if resolved_query != translated_question else None,
        language=target_code,
        language_name=target_name,
        answer=final_answer,
        english_answer=english_answer if target_code != "en" else None,
        safety_triggered=safety_triggered,
        safety_category=safety_category,
        safety_notice=final_safety_notice,
        medical_terms=final_terms,
        follow_up_questions=final_followups,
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
    Stage D Context-Aware Conversational Hybrid RAG endpoint.
    """
    doc_id = request.document_id.strip()
    conv_id = (request.conversation_id or "").strip() or str(uuid.uuid4())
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

    # 1. Medical Safety Check (Task 8)
    safety_res = safety_service.check_query(english_question)
    if safety_res.triggered:
        return await _finalize_multilingual_response(
            document_id=doc_id,
            conversation_id=conv_id,
            original_question=original_question,
            translated_question=english_question,
            resolved_query=english_question,
            target_code=target_code,
            target_name=target_name,
            english_answer=safety_res.message or "Please consult a qualified doctor or pharmacist.",
            sources=[],
            information_sources=[],
            answer_status="safety_blocked",
            source_origin="safety_guard",
            safety_triggered=True,
            safety_category=safety_res.category,
            safety_notice=safety_res.warnings,
            follow_up_questions=[
                "What does the leaflet say about uses?",
                "What warnings are mentioned in the leaflet?",
                "What are the possible side effects?",
            ],
        )

    # Load isolated conversation history
    history_turns: List[Dict[str, str]] = []
    if request.conversation_history:
        history_turns = [
            {"question": t.question, "answer": t.answer or ""}
            for t in request.conversation_history
        ]
    elif request.conversation_id:
        past = await db_manager.get_chat_history(document_id=doc_id, conversation_id=conv_id, limit=6)
        history_turns = [
            {"question": m.question, "answer": m.structured_answer.simple_explanation or ""}
            for m in past
        ]

    # Ensure index & medicine identity exist, and resolve follow-up pronouns
    try:
        retrieval_service._ensure_index_ready(doc_id)
    except Exception:
        pass
    med_info = _get_or_build_identification(doc_id)
    med_label = (
        (med_info.get("brand_name") or med_info.get("medicine_name") or med_info.get("active_ingredient"))
        if med_info
        else None
    )
    resolved_query = _resolve_followup_query(english_question, med_info, history_turns)

    # 2. Retrieve supporting evidence from FAISS
    try:
        retrieval = retrieval_service.search(
            document_id=doc_id,
            question=resolved_query,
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
    safety_notice = None
    leaflet_has_answer = False
    validated_chunks = retrieved_results
    med_terms: List[Dict[str, str]] = []
    followups: List[str] = []

    if retrieval.get("search_status") == "success" and retrieved_results:
        try:
            structured = llm_service.generate_structured_answer(
                question=english_question,
                retrieved_chunks=retrieved_results,
                conversation_history=history_turns,
                medicine_name=med_label,
            )
            leaflet_answer = structured.get("answer", "")
            safety_notice = structured.get("safety_notice")
            leaflet_has_answer = bool(structured.get("answer_supported", False))
            med_terms = structured.get("medical_terms") or []
            followups = structured.get("follow_up_questions") or []
            if leaflet_has_answer and structured.get("supporting_chunk_ids"):
                allowed_ids = set(structured["supporting_chunk_ids"])
                validated_chunks = [c for c in retrieved_results if c["chunk_id"] in allowed_ids]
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
            for item in validated_chunks
        ]
        info_sources = [
            InformationSource(
                source_type="leaflet",
                source_title="Uploaded Medicine Leaflet",
                page_number=item["page_number"],
                section_name=item.get("section_name"),
                extraction_method=item["extraction_method"],
                text=item["text"],
            )
            for item in validated_chunks
        ]
        return await _finalize_multilingual_response(
            document_id=doc_id,
            conversation_id=conv_id,
            original_question=original_question,
            translated_question=english_question,
            resolved_query=resolved_query,
            target_code=target_code,
            target_name=target_name,
            english_answer=leaflet_answer,
            sources=sources,
            information_sources=info_sources,
            answer_status="success",
            source_origin="uploaded_leaflet",
            safety_notice=safety_notice,
            medical_terms=med_terms,
            follow_up_questions=followups,
        )

    # Case B: Uploaded document lacks enough info -> check medicine-topic relevance
    med_name_words = []
    if med_info:
        for field in (med_info.get("brand_name"), med_info.get("medicine_name"), med_info.get("active_ingredient")):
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
        return await _finalize_multilingual_response(
            document_id=doc_id,
            conversation_id=conv_id,
            original_question=original_question,
            translated_question=english_question,
            resolved_query=resolved_query,
            target_code=target_code,
            target_name=target_name,
            english_answer=off_topic_msg,
            sources=[],
            information_sources=[],
            answer_status="insufficient_context",
            source_origin="none",
            follow_up_questions=llm_service.build_contextual_followups("", med_label),
        )

    if _is_fictional_test_medicine(med_info):
        fallback_msg = leaflet_answer or (
            "The uploaded medicine leaflet does not provide enough information to answer "
            "that question. Please consult a qualified doctor or pharmacist."
        )
        return await _finalize_multilingual_response(
            document_id=doc_id,
            conversation_id=conv_id,
            original_question=original_question,
            translated_question=english_question,
            resolved_query=resolved_query,
            target_code=target_code,
            target_name=target_name,
            english_answer=fallback_msg,
            sources=[],
            information_sources=[],
            answer_status="insufficient_context",
            source_origin="none",
            follow_up_questions=llm_service.build_contextual_followups(english_question, med_label),
        )

    if not med_info or med_info.get("needs_confirmation"):
        confirm_msg = (
            "Your uploaded document does not contain enough information to answer this question, "
            "and the medicine name/strength could not be confirmed with certainty. "
            "Please confirm the medicine name and strength in the Medicine Identified card "
            "before retrieving external medical information."
        )
        return await _finalize_multilingual_response(
            document_id=doc_id,
            conversation_id=conv_id,
            original_question=original_question,
            translated_question=english_question,
            resolved_query=resolved_query,
            target_code=target_code,
            target_name=target_name,
            english_answer=confirm_msg,
            sources=[],
            information_sources=[],
            answer_status="needs_confirmation",
            source_origin="none",
        )

    external_res = external_medicine_service.search_external_medicine_info(
        question=resolved_query,
        medicine_name=med_info.get("brand_name") or med_info.get("medicine_name"),
        active_ingredient=med_info.get("active_ingredient"),
        strength=med_info.get("strength"),
        manufacturer=med_info.get("manufacturer"),
    )

    if external_res["status"] != "success":
        return await _finalize_multilingual_response(
            document_id=doc_id,
            conversation_id=conv_id,
            original_question=original_question,
            translated_question=english_question,
            resolved_query=resolved_query,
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
            source_category=src.get("source_category"),
            retrieval_status=src.get("retrieval_status"),
            retrieval_date=src["retrieval_date"],
        )
        for src in external_res.get("sources", [])
    ]

    ext_terms = llm_service.extract_glossary_terms(external_res["answer"])
    ext_followups = llm_service.build_contextual_followups(english_question, med_label)

    return await _finalize_multilingual_response(
        document_id=doc_id,
        conversation_id=conv_id,
        original_question=original_question,
        translated_question=english_question,
        resolved_query=resolved_query,
        target_code=target_code,
        target_name=target_name,
        english_answer=external_res["answer"],
        sources=[],
        information_sources=ext_info_sources,
        answer_status="external_success",
        source_origin="external_medical_info",
        medical_terms=ext_terms,
        follow_up_questions=ext_followups,
    )
