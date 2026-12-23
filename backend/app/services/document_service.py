import logging
from pathlib import Path
from typing import Dict, List

from fastapi import HTTPException, status

from app.services.chunking_service import chunking_service
from app.services.embedding_service import embedding_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.ocr_service import ocr_service
from app.services.pdf_extractor import pdf_extractor
from app.services.text_processor import text_processor
from app.services.vectorstore_service import vectorstore_service
from app.utils.metadata_manager import metadata_manager

logger = logging.getLogger(__name__)


class DocumentService:
    """
    Coordinates extraction, chunking, embeddings, medicine identification, and FAISS indexing.
    """

    def process_document(
        self,
        file_path: Path,
        file_ext: str,
        document_id: str,
        original_filename: str,
    ) -> Dict:
        ext = file_ext.lower().lstrip(".")
        extracted_pages: List[Dict] = []

        if ext == "pdf":
            raw_pages = pdf_extractor.extract_pages(file_path)
            for page_info in raw_pages:
                page_num = page_info["page"]
                if page_info["needs_ocr"]:
                    ocr_raw = ocr_service.extract_text_from_image(
                        page_info["image"],
                        page_number=page_num,
                    )
                    cleaned = text_processor.clean_text(ocr_raw or page_info["text"])
                    method = "OCR"
                else:
                    cleaned = text_processor.clean_text(page_info["text"])
                    method = "PDF_TEXT"

                extracted_pages.append(
                    {
                        "page": page_num,
                        "method": method,
                        "text": cleaned,
                    }
                )
        elif ext in {"jpg", "jpeg", "png"}:
            ocr_raw = ocr_service.extract_text_from_image(file_path, page_number=1)
            cleaned = text_processor.clean_text(ocr_raw)
            extracted_pages.append(
                {
                    "page": 1,
                    "method": "OCR",
                    "text": cleaned,
                }
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file type '{ext}'.",
            )

        has_readable_text = any(bool(p["text"].strip()) for p in extracted_pages)
        if not has_readable_text:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No readable text could be extracted from the uploaded medicine leaflet.",
            )

        # Phase 3.1: Chunking
        chunks = chunking_service.chunk_pages(
            document_id=document_id,
            extracted_pages=extracted_pages,
        )
        if not chunks:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No valid text chunks could be created from the extracted leaflet.",
            )

        # Phase 3.1: Embedding Generation
        embeddings = embedding_service.generate_embeddings(chunks)
        embedding_dim = (
            int(embeddings.shape[1]) if embeddings.ndim == 2 and len(embeddings) > 0 else 384
        )

        # Phase 4.1: Medicine Identification
        combined_preview = "\n\n".join(p["text"] for p in extracted_pages[:2])
        medicine_identification = medicine_identification_service.identify_from_text(combined_preview)

        # Phase 3.1 + 4.1: Save chunks.json, embeddings.npy, metadata.json
        metadata_manager.save_processed_document(
            document_id=document_id,
            filename=original_filename,
            total_pages=len(extracted_pages),
            chunks=chunks,
            embeddings=embeddings,
            embedding_model=embedding_service.model_name,
            embedding_dimension=embedding_dim,
            medicine_identification=medicine_identification,
        )

        # Phase 3.2: Build and persist document-specific FAISS index
        index_meta = vectorstore_service.build_index_for_document(
            document_id=document_id,
            filename=original_filename,
            embedding_model=embedding_service.model_name,
        )

        return {
            "success": True,
            "document_id": document_id,
            "filename": original_filename,
            "file_type": ext,
            "extraction_status": "completed",
            "chunking_status": "completed",
            "embedding_status": "completed",
            "indexing_status": "completed",
            "total_pages": len(extracted_pages),
            "total_chunks": len(chunks),
            "total_indexed_chunks": index_meta["total_indexed_chunks"],
            "embedding_dimension": embedding_dim,
            "vector_dimension": index_meta["embedding_dimension"],
            "medicine_identification": medicine_identification,
            "extracted_text": extracted_pages,
            "message": "Medicine leaflet extracted, chunked, embedded, and indexed in FAISS successfully.",
        }


document_service = DocumentService()
