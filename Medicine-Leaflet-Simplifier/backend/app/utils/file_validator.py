import io
import re
from pathlib import Path
from typing import Tuple

import fitz  # PyMuPDF
from fastapi import HTTPException, UploadFile, status
from PIL import Image

from app.config import settings

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "application/octet-stream",
}


def sanitize_filename(filename: str) -> str:
    """Prevent path traversal and unsafe characters in uploaded filenames."""
    base_name = Path(filename).name
    sanitized = re.sub(r"[^A-Za-z0-9._-]", "_", base_name)
    return sanitized or "medicine_leaflet"


def _verify_file_signature_and_integrity(content: bytes, ext: str) -> None:
    """Verify magic bytes and basic structural integrity for PDF and image files."""
    if ext == ".pdf":
        if not content.startswith(b"%PDF"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid PDF file: file signature does not match PDF format.",
            )
        try:
            with fitz.open(stream=content, filetype="pdf") as doc:
                if doc.page_count < 1:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Uploaded PDF contains no pages.",
                    )
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Corrupted or unreadable PDF file: {exc}",
            ) from exc

    elif ext in {".jpg", ".jpeg", ".png"}:
        expected_magic = b"\x89PNG\r\n\x1a\n" if ext == ".png" else b"\xff\xd8\xff"
        if not content.startswith(expected_magic):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid {ext.lstrip('.').upper()} file: content does not match extension.",
            )
        try:
            with Image.open(io.BytesIO(content)) as img:
                img.verify()
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Corrupted or unreadable image file: {exc}",
            ) from exc


async def validate_upload_file(file: UploadFile) -> Tuple[str, str, bytes]:
    """
    Validate uploaded file extension, MIME type, size (<= 10 MB),
    magic bytes, and structural integrity.
    Returns (sanitized_filename, extension, raw_bytes).
    """
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No filename provided.",
        )

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed formats: PDF, JPG, JPEG, PNG.",
        )

    if file.content_type and file.content_type.lower() not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported content type '{file.content_type}'.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.max_file_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size exceeds the maximum allowed limit of {settings.MAX_FILE_SIZE_MB} MB.",
        )

    _verify_file_signature_and_integrity(content, ext)
    return sanitize_filename(file.filename), ext, content
