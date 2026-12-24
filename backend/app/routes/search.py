from typing import List, Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.services.retrieval_service import retrieval_service

router = APIRouter(prefix="/api", tags=["Search"])


class SearchRequest(BaseModel):
    document_id: str = Field(..., min_length=1, description="Unique ID of the uploaded leaflet.")
    question: str = Field(..., min_length=1, max_length=2000, description="User question.")
    top_k: int = Field(default=5, ge=1, le=20, description="Number of passages to retrieve.")
    min_similarity: Optional[float] = Field(
        default=None,
        ge=-1.0,
        le=1.0,
        description="Optional minimum cosine similarity threshold.",
    )


class SearchResultItem(BaseModel):
    chunk_id: str
    text: str
    page_number: int
    similarity_score: float
    extraction_method: str


class SearchResponse(BaseModel):
    document_id: str
    question: str
    results: List[SearchResultItem]
    total_results: int
    search_status: str


@router.post("/search", response_model=SearchResponse)
async def search_leaflet(request: SearchRequest):
    """
    Perform document-isolated FAISS semantic search over the uploaded medicine leaflet.
    Returns original unmodified leaflet passages with page numbers and similarity scores.
    """
    if not request.document_id.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="document_id cannot be empty.",
        )
    if not request.question.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="question cannot be empty.",
        )

    try:
        return retrieval_service.search(
            document_id=request.document_id,
            question=request.question,
            top_k=request.top_k,
            min_similarity=request.min_similarity,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Vector search index could not be loaded.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Semantic search failed. Please try again.",
        ) from exc
