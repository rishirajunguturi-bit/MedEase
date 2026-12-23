from datetime import datetime, timezone
from typing import List, Optional
from pydantic import BaseModel, Field


class DocumentChunk(BaseModel):
    """Represents a single processed text chunk with provenance metadata."""

    chunk_id: str
    document_id: str
    page_number: int = Field(ge=1)
    section_name: str = "General Information"
    original_text: str


class DocumentMetadata(BaseModel):
    """Metadata persisted for an uploaded medicine leaflet."""

    document_id: str
    user_id: str = "default_user"
    filename: str
    medicine_name: str
    file_type: str
    file_size_bytes: int
    total_pages: int
    total_chunks: int
    extraction_method: str
    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    preview_text: Optional[str] = None


class UploadResponse(BaseModel):
    """API response returned after uploading and indexing a medicine leaflet."""

    document_id: str
    filename: str
    medicine_name: str
    file_type: str
    total_pages: int
    total_chunks: int
    extraction_method: str
    uploaded_at: datetime
    message: str


class DocumentListResponse(BaseModel):
    """List of uploaded documents."""

    documents: List[DocumentMetadata]
