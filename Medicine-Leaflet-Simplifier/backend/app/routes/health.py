from fastapi import APIRouter

from app.config import settings
from app.database.mongodb import db_manager

router = APIRouter(prefix="/api", tags=["Health"])


@router.get("/health")
async def health_check():
    """Return backend health, MongoDB, and Gemini configuration status."""
    return {
        "status": "ok",
        "service": "medicine-leaflet-simplifier",
        "phase": 4,
        "mongodb": "connected" if db_manager.connected else "in-memory-fallback",
        "gemini_configured": bool(settings.GEMINI_API_KEY and settings.GEMINI_API_KEY != "your_gemini_api_key"),
    }
