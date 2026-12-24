from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.services.translation_service import TranslationServiceError, translation_service

router = APIRouter(prefix="/api", tags=["Translation"])


class TranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=6000)
    target_language: str = Field(..., min_length=2)


class TranslateResponse(BaseModel):
    translated_text: str
    target_language: str
    language_name: str


@router.post("/translate", response_model=TranslateResponse)
async def translate_text(request: TranslateRequest):
    """Translate a medicine explanation into English, Telugu, Hindi, Tamil, or Kannada."""
    try:
        code, name = translation_service.normalize_language(request.target_language)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    try:
        translated = translation_service.translate_explanation(request.text, code)
        return TranslateResponse(
            translated_text=translated,
            target_language=code,
            language_name=name,
        )
    except TranslationServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
