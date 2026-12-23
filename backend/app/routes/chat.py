import uuid

from fastapi import APIRouter, HTTPException, status

from app.database.mongodb import db_manager
from app.models.chat import ChatMessageRecord, ChatRequest, ChatResponse
from app.services.rag_service import rag_service
from app.services.vector_store import vector_store

router = APIRouter(prefix="/api", tags=["Chat"])


@router.post("/chat", response_model=ChatResponse)
async def chat_with_leaflet(request: ChatRequest):
    """Ask a question grounded strictly in the selected uploaded medicine leaflet."""
    doc_meta = await db_manager.get_document(request.document_id)
    if doc_meta is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{request.document_id}' not found. Please upload a leaflet first.",
        )

    if not vector_store.exists(request.document_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vector index for this document is missing. Please re-upload the leaflet.",
        )

    try:
        response = rag_service.answer_question(
            document_id=request.document_id,
            medicine_name=doc_meta.medicine_name,
            question=request.question,
            language=request.language,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error generating explanation: {exc}",
        ) from exc

    record = ChatMessageRecord(
        message_id=str(uuid.uuid4()),
        document_id=request.document_id,
        user_id=request.user_id,
        question=request.question,
        language=response.language,
        safety_triggered=response.safety_triggered,
        safety_category=response.safety_category,
        insufficient_info=response.insufficient_info,
        structured_answer=response.structured_answer,
        citations=response.citations,
        created_at=response.created_at,
    )
    await db_manager.save_chat_message(record)
    await db_manager.set_user_language(request.user_id, response.language)

    return response
