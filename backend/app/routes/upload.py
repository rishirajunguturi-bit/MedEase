import shutil
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field

from app.config import settings
from app.database.mongodb import db_manager
from app.models.document import DocumentListResponse, DocumentMetadata
from app.services.chunking_service import chunking_service
from app.services.document_service import document_service
from app.services.embedding_service import embedding_service
from app.services.job_manager import job_manager
from app.services.vectorstore_service import vectorstore_service
from app.utils.file_validator import validate_upload_file
from app.utils.metadata_manager import metadata_manager

router = APIRouter(prefix="/api", tags=["Upload"])


@router.post("/upload")
async def upload_leaflet(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    user_id: str = Form(default="default_user"),
    sync: bool = Form(default=False),
):
    """
    Upload a medicine leaflet (PDF, JPG, JPEG, PNG), validate content and size (<= 10 MB),
    store it, and process in the background (returning document_id + processing_id immediately)
    unless sync=true is explicitly requested.
    """
    sanitized_name, ext, content = await validate_upload_file(file)

    document_id = str(uuid.uuid4())
    stored_filename = f"{document_id}_{sanitized_name}"
    stored_path = settings.UPLOAD_DIR / stored_filename
    stored_path.write_bytes(content)

    if not sync:
        job = job_manager.create_job(
            document_id=document_id,
            file_path=stored_path,
            file_ext=ext,
            filename=sanitized_name,
            user_id=user_id,
            file_size_bytes=len(content),
        )
        background_tasks.add_task(job_manager.run_job, job["processing_id"])
        return {
            "success": True,
            "document_id": document_id,
            "processing_id": job["processing_id"],
            "filename": sanitized_name,
            "file_type": ext,
            "status": job["status"],
            "message": "Document uploaded. Processing started in the background.",
        }

    try:
        result = document_service.process_document(
            file_path=stored_path,
            file_ext=ext,
            document_id=document_id,
            original_filename=sanitized_name,
        )

        methods = {page["method"] for page in result["extracted_text"]}
        extraction_method = "+".join(sorted(methods))
        preview_text = result["extracted_text"][0]["text"][:240] if result["extracted_text"] else ""
        medicine_name = sanitized_name.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()

        doc_meta = DocumentMetadata(
            document_id=document_id,
            user_id=user_id,
            filename=sanitized_name,
            medicine_name=medicine_name,
            file_type=result["file_type"].upper(),
            file_size_bytes=len(content),
            total_pages=result["total_pages"],
            total_chunks=result["total_chunks"],
            extraction_method=extraction_method,
            uploaded_at=datetime.now(timezone.utc),
            preview_text=preview_text,
        )
        await db_manager.save_document(doc_meta)

        result["stored_in_db"] = db_manager.connected
        return result
    except HTTPException:
        stored_path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process medicine leaflet. Please try again.",
        ) from exc


@router.get("/jobs/{job_id}")
async def get_processing_job(job_id: str):
    """Poll the status and timings of a background document-processing job."""
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Processing job not found.")
    return job


@router.post("/jobs/{job_id}/retry")
async def retry_processing_job(job_id: str, background_tasks: BackgroundTasks):
    """Retry a failed background document-processing job."""
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Processing job not found.")
    background_tasks.add_task(job_manager.run_job, job_id)
    return {
        "success": True,
        "processing_id": job_id,
        "document_id": job["document_id"],
        "status": "UPLOADED",
        "message": "Processing job re-queued.",
    }


@router.get("/documents", response_model=DocumentListResponse)
async def list_documents(user_id: str = "default_user"):
    """List uploaded medicine leaflets stored in MongoDB."""
    documents = await db_manager.list_documents(user_id=user_id)
    return DocumentListResponse(documents=documents)


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: str,
    user_id: Optional[str] = Query(default=None, description="Anonymous session/visitor ID."),
):
    """Delete an uploaded document, its processed chunks/embeddings, FAISS index, and chat history."""
    doc_id = document_id.strip()
    if not doc_id or "/" in doc_id or "\\" in doc_id or ".." in doc_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid document_id.")

    # Verify ownership when document is scoped to an anonymous visitor ID
    existing_doc = await db_manager.get_document(doc_id)
    if existing_doc and existing_doc.user_id and existing_doc.user_id != "default_user":
        if not user_id or user_id.strip() != existing_doc.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this document.",
            )

    # Delete uploaded raw file(s)
    for path in settings.UPLOAD_DIR.glob(f"{doc_id}_*"):
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass

    # Delete processed chunks/embeddings and FAISS index directories
    for base_dir in (settings.PROCESSED_DIR / "documents" / doc_id, settings.VECTORSTORE_DIR / "documents" / doc_id):
        if base_dir.exists() and base_dir.is_dir():
            shutil.rmtree(base_dir, ignore_errors=True)

    deleted_docs = await db_manager.delete_document(document_id=doc_id, user_id=user_id)
    deleted_msgs = await db_manager.clear_chat_history(document_id=doc_id)

    return {
        "success": True,
        "document_id": doc_id,
        "deleted_documents": deleted_docs,
        "deleted_messages": deleted_msgs,
        "message": "Document, vector index, and associated conversation history deleted.",
    }


class RestoreDocumentRequest(BaseModel):
    document_id: str = Field(..., min_length=1)
    filename: str = Field(..., min_length=1)
    extracted_text: List[Dict] = Field(..., min_length=1)
    medicine_identification: Optional[Dict] = None
    user_id: str = Field(default="default_user")


@router.post("/documents/restore")
async def restore_document_index(request: RestoreDocumentRequest):
    """
    Rebuild chunks, embeddings, and FAISS index from already-extracted page text
    when ephemeral server storage is cleared after a host restart/spin-down.
    """
    doc_id = request.document_id.strip()
    if not doc_id or "/" in doc_id or "\\" in doc_id or ".." in doc_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid document_id.")

    if vectorstore_service.index_exists(doc_id) and metadata_manager.load_metadata(doc_id):
        return {"success": True, "document_id": doc_id, "restored": False}

    chunks = chunking_service.chunk_pages(
        document_id=doc_id,
        extracted_pages=request.extracted_text,
    )
    if not chunks:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No valid text chunks could be restored.",
        )

    embeddings = embedding_service.generate_embeddings(chunks)
    embedding_dim = int(embeddings.shape[1]) if embeddings.ndim == 2 and len(embeddings) > 0 else 384

    metadata_manager.save_processed_document(
        document_id=doc_id,
        filename=request.filename,
        total_pages=len(request.extracted_text),
        chunks=chunks,
        embeddings=embeddings,
        embedding_model=embedding_service.model_name,
        embedding_dimension=embedding_dim,
        medicine_identification=request.medicine_identification,
    )
    vectorstore_service.build_index_for_document(
        document_id=doc_id,
        filename=request.filename,
        embedding_model=embedding_service.model_name,
    )
    return {"success": True, "document_id": doc_id, "restored": True}
