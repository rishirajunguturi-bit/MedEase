import logging
from typing import List

from app.models.chat import ChatResponse, SourceCitation, StructuredAnswer
from app.services.llm_service import llm_service
from app.services.safety_service import safety_service
from app.services.translation_service import translation_service
from app.services.vector_store import vector_store

logger = logging.getLogger(__name__)


class RAGService:
    """Orchestrates safety checks, FAISS retrieval, Gemini grounding, citations, and translation."""

    def answer_question(
        self,
        document_id: str,
        medicine_name: str,
        question: str,
        language: str = "English",
    ) -> ChatResponse:
        target_language = translation_service.validate_language(language)

        # 1. Medical safety checks
        safety_result = safety_service.check_query(question)
        if safety_result.triggered:
            safe_structured = StructuredAnswer(
                simple_explanation=safety_result.message,
                important_warnings=safety_result.warnings,
            )
            if target_language != "English":
                safe_structured = translation_service.translate_structured_answer(
                    safe_structured,
                    target_language=target_language,
                    medicine_name=medicine_name,
                )
            return ChatResponse(
                document_id=document_id,
                medicine_name=medicine_name,
                question=question,
                language=target_language,
                safety_triggered=True,
                safety_category=safety_result.category,
                insufficient_info=False,
                structured_answer=safe_structured,
                citations=[],
            )

        # 2. Retrieve relevant chunks ONLY from the active document's FAISS index
        matches = vector_store.search(document_id=document_id, query=question, top_k=5, min_score=0.15)
        if not matches:
            insufficient_answer = StructuredAnswer(
                simple_explanation=(
                    f"The uploaded leaflet for {medicine_name} does not provide sufficient information "
                    "to answer that question. Please consult a qualified doctor or pharmacist for guidance."
                )
            )
            if target_language != "English":
                insufficient_answer = translation_service.translate_structured_answer(
                    insufficient_answer,
                    target_language=target_language,
                    medicine_name=medicine_name,
                )
            return ChatResponse(
                document_id=document_id,
                medicine_name=medicine_name,
                question=question,
                language=target_language,
                safety_triggered=False,
                insufficient_info=True,
                structured_answer=insufficient_answer,
                citations=[],
            )

        retrieved_chunks = [chunk for chunk, _ in matches]

        # 3. Generate grounded, simplified explanation via Gemini
        structured_answer, insufficient_info = llm_service.generate_grounded_explanation(
            medicine_name=medicine_name,
            question=question,
            retrieved_chunks=retrieved_chunks,
        )

        # 4. Translate simplified explanation if user selected a non-English language
        # Original leaflet citations remain in their original language.
        if target_language != "English":
            structured_answer = translation_service.translate_structured_answer(
                structured_answer,
                target_language=target_language,
                medicine_name=medicine_name,
            )

        citations: List[SourceCitation] = [
            SourceCitation(
                page_number=chunk.page_number,
                section_name=chunk.section_name,
                original_text=chunk.original_text,
            )
            for chunk in retrieved_chunks
        ]

        return ChatResponse(
            document_id=document_id,
            medicine_name=medicine_name,
            question=question,
            language=target_language,
            safety_triggered=False,
            insufficient_info=insufficient_info,
            structured_answer=structured_answer,
            citations=citations,
        )


rag_service = RAGService()
