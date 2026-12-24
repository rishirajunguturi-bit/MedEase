from typing import Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.services.symptom_service import symptom_guidance_service

router = APIRouter(prefix="/api/symptoms", tags=["AI Symptom Guidance"])


class SymptomAnalyzeRequest(BaseModel):
    symptoms: str = Field(..., min_length=1, max_length=2000, description="User symptom description.")
    language: str = Field(default="en", description="Target language code: en, te, hi, ta, kn.")
    session_id: Optional[str] = Field(default=None, description="Optional existing symptom session ID.")


class SymptomFollowUpRequest(BaseModel):
    session_id: str = Field(..., min_length=1, description="Active symptom session ID.")
    reply: str = Field(..., min_length=1, max_length=2000, description="User reply or additional symptom details.")
    language: str = Field(default="en", description="Target language code: en, te, hi, ta, kn.")


@router.post("/analyze")
async def analyze_symptoms(request: SymptomAnalyzeRequest):
    """Analyze user-described symptoms and return general educational guidance and safety warnings."""
    try:
        return symptom_guidance_service.analyze(
            symptoms=request.symptoms,
            language=request.language,
            session_id=request.session_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to analyze symptoms.",
        ) from exc


@router.post("/follow-up")
async def follow_up_symptoms(request: SymptomFollowUpRequest):
    """Continue an active symptom guidance session with follow-up details."""
    try:
        return symptom_guidance_service.follow_up(
            session_id=request.session_id,
            reply=request.reply,
            language=request.language,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process symptom follow-up.",
        ) from exc
