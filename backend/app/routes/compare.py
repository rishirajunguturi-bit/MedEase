from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.services.comparison_service import comparison_service

router = APIRouter(prefix="/api", tags=["Medicine Comparison"])


class CompareRequest(BaseModel):
    document_id_a: str = Field(..., min_length=1)
    document_id_b: str = Field(..., min_length=1)
    language: str = Field(default="en")


@router.post("/compare")
async def compare_medicines(request: CompareRequest):
    """Compare two verified medicines side-by-side with separate source citations."""
    try:
        return comparison_service.compare_documents(
            document_id_a=request.document_id_a,
            document_id_b=request.document_id_b,
            language=request.language,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Medicine comparison could not be completed. Please try again.",
        ) from exc
