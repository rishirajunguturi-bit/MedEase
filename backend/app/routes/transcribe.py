import logging

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from google.genai import errors as genai_errors
from google.genai import types

from app.config import settings
from app.services.llm_service import LLMServiceError, llm_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Transcription"])

LANGUAGE_NAMES = {
    "en": "English",
    "te": "Telugu",
    "hi": "Hindi",
    "ta": "Tamil",
    "kn": "Kannada",
}

ALLOWED_MIME_PREFIXES = ("audio/", "video/webm")
MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB


@router.post("/transcribe")
async def transcribe_audio(
    audio: UploadFile = File(...),
    language: str = Form("en"),
):
    """Transcribe a short voice clip using Gemini when browser SpeechRecognition is unavailable."""
    raw_type = (audio.content_type or "audio/webm").split(";")[0].strip().lower()
    if not raw_type.startswith(ALLOWED_MIME_PREFIXES):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format: {raw_type}.",
        )

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording.")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio recording is too large (max 10 MB).")

    mime_type = "audio/webm" if raw_type == "video/webm" else raw_type
    lang_code = (language or "en").strip().lower()
    lang_name = LANGUAGE_NAMES.get(lang_code, "English")

    prompt = (
        f"Transcribe the spoken audio accurately in {lang_name}. "
        "Return ONLY the exact transcribed text with no quotes, markdown, or extra commentary. "
        "If no clear speech is audible, return an empty string."
    )

    try:
        client = llm_service._get_client()
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=[
                prompt,
                types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
            ],
        )
        transcript = (response.text or "").strip().strip('"').strip("'")
        return {
            "success": True,
            "transcript": transcript,
            "language": lang_code,
        }
    except LLMServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
    except genai_errors.APIError as exc:
        logger.warning("Gemini transcription API error: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="Voice transcription service failed. Please try typing your question.",
        )
    except Exception as exc:
        logger.exception("Unexpected error during audio transcription: %s", exc)
        raise HTTPException(
            status_code=500,
            detail="Could not transcribe voice input. Please try again.",
        )
