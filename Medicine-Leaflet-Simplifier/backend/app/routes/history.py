from typing import Optional

from fastapi import APIRouter

from app.database.mongodb import db_manager
from app.models.chat import HistoryResponse

router = APIRouter(prefix="/api", tags=["History"])


@router.get("/history", response_model=HistoryResponse)
async def get_history(document_id: Optional[str] = None, user_id: str = "default_user"):
    """Retrieve persisted conversation history for a document or user."""
    messages = await db_manager.get_chat_history(document_id=document_id, user_id=user_id)
    return HistoryResponse(document_id=document_id, messages=messages)
