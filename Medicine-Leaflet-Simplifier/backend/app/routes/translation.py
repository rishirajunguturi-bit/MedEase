from fastapi import APIRouter, HTTPException, status

from app.models.chat import TranslateRequest, TranslateResponse
from app.services.translation_service import translation_service

router = APIRouter(prefix="/api", tags=["Translation"])


@router.post("/translate", response_model=TranslateResponse)
async def translate_explanation(request: TranslateRequest):
    """Translate simplified leaflet explanations into English, Telugu, Hindi, Tamil, or Kannada."""
    if not request.text and not request.structured_answer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either 'text' or 'structured_answer' to translate.",
        )

    try:
        translated_text = None
        translated_structured = None

        if request.text:
            translated_text = translation_service.translate_text(
                text=request.text,
                target_language=request.target_language,
                source_language=request.source_language,
                medicine_name=request.medicine_name,
            )

        if request.structured_answer:
            translated_structured = translation_service.translate_structured_answer(
                structured=request.structured_answer,
                target_language=request.target_language,
                source_language=request.source_language,
                medicine_name=request.medicine_name,
            )

        return TranslateResponse(
            target_language=translation_service.validate_language(request.target_language),
            translated_text=translated_text,
            translated_structured_answer=translated_structured,
            provider=translation_service.provider.provider_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Translation failed: {exc}",
        ) from exc
