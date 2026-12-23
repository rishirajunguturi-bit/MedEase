from typing import List

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.config import settings
from app.services.llm_service import LLMServiceError, llm_service
from app.services.retrieval_service import retrieval_service

router = APIRouter(prefix="/api", tags=["RAG Ask"])


class AskRequest(BaseModel):
    document_id: str = Field(..., min_length=1, description="Unique ID of the uploaded leaflet.")
    question: str = Field(..., min_length=1, max_length=2000, description="User question.")
    top_k: int = Field(default=5, ge=1, le=20, description="Number of passages to retrieve.")


class SourceItem(BaseModel):
    chunk_id: str
    page_number: int
    extraction_method: str
    similarity_score: float
    text: str


class AskResponse(BaseModel):
    document_id: str
    question: str
    answer: str
    sources: List[SourceItem]
    answer_status: str
    model: str


@router.post("/ask", response_model=AskResponse)
async def ask_leaflet(request: AskRequest):
    """
    Phase 4 RAG endpoint:
    1. Retrieve relevant passages from the document-specific FAISS index.
    2. If insufficient context, return a safe no-information response without calling Gemini.
    3. Otherwise, generate a simplified explanation using Gemini with traceable citations.
    """
    doc_id = request.document_id.strip()
    question = request.question.strip()

    if not doc_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="document_id cannot be empty.",
        )
    if not question:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="question cannot be empty.",
        )

    try:
        retrieval = retrieval_service.search(
            document_id=doc_id,
            question=question,
            top_k=request.top_k,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc

    retrieved_results = retrieval.get("results", [])
    if retrieval.get("search_status") == "no_results" or not retrieved_results:
        return AskResponse(
            document_id=doc_id,
            question=question,
            answer=(
                "The uploaded medicine leaflet does not provide enough information to answer "
                "that question. Please consult a qualified doctor or pharmacist for guidance."
            ),
            sources=[],
            answer_status="insufficient_context",
            model=settings.GEMINI_MODEL,
        )

    try:
        answer = llm_service.generate_answer(
            question=question,
            retrieved_chunks=retrieved_results,
        )
    except LLMServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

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

    return AskResponse(
        document_id=doc_id,
        question=question,
        answer=answer,
        sources=sources,
        answer_status="success",
        model=settings.GEMINI_MODEL,
    )
