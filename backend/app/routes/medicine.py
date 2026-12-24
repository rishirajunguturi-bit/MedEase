from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.services.medicine_intelligence_service import medicine_intelligence_service

router = APIRouter(prefix="/api", tags=["Medicine Intelligence"])


class MedicineSummaryRequest(BaseModel):
    document_id: str = Field(..., min_length=1, description="Uploaded document ID.")
    language: str = Field(default="en", description="Target language code: en, te, hi, ta, kn.")


@router.post("/medicine/summary")
async def generate_medicine_summary(request: MedicineSummaryRequest):
    """Automatically generate a grounded Medicine Overview and Quick Information Card."""
    try:
        return medicine_intelligence_service.generate_medicine_summary(
            document_id=request.document_id.strip(),
            language=request.language,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate medicine summary.",
        ) from exc


@router.get("/documents/{document_id}/warnings")
async def get_document_warnings(
    document_id: str,
    language: str = Query(default="en", description="Target language code: en, te, hi, ta, kn."),
):
    """Automatically extract and classify grounded precautions and warnings from an uploaded document."""
    try:
        return medicine_intelligence_service.extract_document_warnings(
            document_id=document_id.strip(),
            language=language,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to extract document warnings.",
        ) from exc
