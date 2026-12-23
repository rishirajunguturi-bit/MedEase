from typing import List, Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.config import settings
from app.services.external_medicine_service import external_medicine_service
from app.services.llm_service import LLMServiceError, llm_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.retrieval_service import retrieval_service
from app.utils.metadata_manager import metadata_manager

router = APIRouter(prefix="/api", tags=["Hybrid RAG Ask"])

INSUFFICIENT_PHRASES = (
    "does not provide enough information",
    "does not contain enough information",
    "not enough information",
    "does not mention",
    "not mentioned in the",
    "insufficient information",
)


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
    answer: str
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


@router.post("/ask", response_model=AskResponse)
async def ask_leaflet(request: AskRequest):
    """
    Phase 4.1 Hybrid RAG endpoint:
    1. Search the uploaded document's FAISS index.
    2. If the uploaded leaflet has sufficient information, answer strictly from the leaflet.
    3. If the uploaded leaflet lacks sufficient information (e.g. tablet strip photo),
       use the identified medicine + Google Search grounding to retrieve external medical info,
       clearly distinguishing external sources from uploaded leaflet sources.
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
    leaflet_answer = ""
    leaflet_has_answer = False

    if retrieval.get("search_status") == "success" and retrieved_results:
        try:
            leaflet_answer = llm_service.generate_answer(
                question=question,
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
        return AskResponse(
            document_id=doc_id,
            question=question,
            answer=leaflet_answer,
            sources=sources,
            information_sources=info_sources,
            answer_status="success",
            source_origin="uploaded_leaflet",
            model=settings.GEMINI_MODEL,
        )

    # Case B: Uploaded document lacks enough information -> Hybrid fallback to external retrieval
    med_info = _get_or_build_identification(doc_id)

    # Never perform external real-world lookup on fictional test medicines
    if _is_fictional_test_medicine(med_info):
        return AskResponse(
            document_id=doc_id,
            question=question,
            answer=leaflet_answer
            or (
                "The uploaded medicine leaflet does not provide enough information to answer "
                "that question. Please consult a qualified doctor or pharmacist."
            ),
            sources=[],
            information_sources=[],
            answer_status="insufficient_context",
            source_origin="none",
            model=settings.GEMINI_MODEL,
        )

    # If medicine identification is ambiguous/unidentified, ask user to confirm first
    if not med_info or med_info.get("needs_confirmation"):
        return AskResponse(
            document_id=doc_id,
            question=question,
            answer=(
                "Your uploaded document does not contain enough information to answer this question, "
                "and the medicine name/strength could not be confirmed with certainty. "
                "Please confirm the medicine name and strength in the Medicine Identified card "
                "before retrieving external medical information."
            ),
            sources=[],
            information_sources=[],
            answer_status="needs_confirmation",
            source_origin="none",
            model=settings.GEMINI_MODEL,
        )

    # Perform grounded external retrieval
    external_res = external_medicine_service.search_external_medicine_info(
        question=question,
        medicine_name=med_info.get("medicine_name"),
        active_ingredient=med_info.get("active_ingredient"),
        strength=med_info.get("strength"),
        manufacturer=med_info.get("manufacturer"),
    )

    if external_res["status"] != "success":
        return AskResponse(
            document_id=doc_id,
            question=question,
            answer=external_res["answer"],
            sources=[],
            information_sources=[],
            answer_status="insufficient_context",
            source_origin="none",
            model=settings.GEMINI_MODEL,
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

    return AskResponse(
        document_id=doc_id,
        question=question,
        answer=external_res["answer"],
        sources=[],
        information_sources=ext_info_sources,
        answer_status="external_success",
        source_origin="external_medical_info",
        model=settings.GEMINI_MODEL,
    )
