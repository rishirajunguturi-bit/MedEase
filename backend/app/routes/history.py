from typing import Optional

from fastapi import APIRouter, HTTPException, status

from app.database.mongodb import db_manager
from app.models.chat import HistoryResponse

router = APIRouter(prefix="/api", tags=["History"])


@router.get("/history", response_model=HistoryResponse)
async def get_history(
    document_id: Optional[str] = None,
    conversation_id: Optional[str] = None,
):
    """Retrieve isolated conversation history by conversation_id and/or document_id."""
    if not (conversation_id and conversation_id.strip()) and not (document_id and document_id.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either 'conversation_id' or 'document_id' to retrieve history.",
        )
    messages = await db_manager.get_chat_history(
        document_id=document_id,
        conversation_id=conversation_id,
    )
    return HistoryResponse(
        conversation_id=conversation_id,
        document_id=document_id,
        messages=messages,
    )


@router.delete("/history")
async def clear_history(
    conversation_id: Optional[str] = None,
    document_id: Optional[str] = None,
):
    """Clear conversation history for an isolated conversation_id or document_id."""
    if not (conversation_id and conversation_id.strip()) and not (document_id and document_id.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either 'conversation_id' or 'document_id' to clear history.",
        )
    deleted = await db_manager.clear_chat_history(
        conversation_id=conversation_id,
        document_id=document_id,
    )
    return {"cleared": True, "deleted_count": deleted}
