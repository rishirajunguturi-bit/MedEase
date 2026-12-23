import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status

from app.config import settings
from app.database.mongodb import db_manager
from app.models.document import DocumentListResponse, DocumentMetadata
from app.services.document_service import document_service
from app.utils.file_validator import validate_upload_file

router = APIRouter(prefix="/api", tags=["Upload"])


@router.post("/upload")
async def upload_leaflet(
    file: UploadFile = File(...),
    user_id: str = Form(default="default_user"),
):
    """
    Upload a medicine leaflet (PDF, JPG, JPEG, PNG), validate content and size (<= 10 MB),
    extract text, chunk, embed, index in FAISS, and persist metadata to MongoDB.
    """
    sanitized_name, ext, content = await validate_upload_file(file)

    document_id = str(uuid.uuid4())
    stored_filename = f"{document_id}_{sanitized_name}"
    stored_path = settings.UPLOAD_DIR / stored_filename
    stored_path.write_bytes(content)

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
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process medicine leaflet: {exc}",
        ) from exc


@router.get("/documents", response_model=DocumentListResponse)
async def list_documents(user_id: str = "default_user"):
    """List uploaded medicine leaflets stored in MongoDB."""
    documents = await db_manager.list_documents(user_id=user_id)
    return DocumentListResponse(documents=documents)
