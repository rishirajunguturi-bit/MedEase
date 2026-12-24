from concurrent.futures import ThreadPoolExecutor
import logging
import time
from pathlib import Path
from typing import Callable, Dict, List, Optional

from fastapi import HTTPException, status

from app.services.chunking_service import chunking_service
from app.services.embedding_service import embedding_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.ocr_service import ocr_service
from app.services.pdf_extractor import pdf_extractor
from app.services.text_processor import text_processor
from app.services.vectorstore_service import vectorstore_service
from app.utils.metadata_manager import metadata_manager
from app.utils.timing import StageTimer

logger = logging.getLogger(__name__)


class DocumentService:
    """
    Coordinates extraction (with OCR confidence), section-aware chunking,
    embeddings, medicine identification, and FAISS indexing with structured timing.
    """

    def process_document(
        self,
        file_path: Path,
        file_ext: str,
        document_id: str,
        original_filename: str,
        progress_callback: Optional[Callable[[str], None]] = None,
    ) -> Dict:
        total_t0 = time.perf_counter()
        timer = StageTimer(document_id)
        ext = file_ext.lower().lstrip(".")
        extracted_pages: List[Dict] = []

        if progress_callback:
            progress_callback("EXTRACTING")

        if ext == "pdf":
            raw_pages = timer.run("pdf_extraction", pdf_extractor.extract_pages, file_path)
            ocr_pages = [p for p in raw_pages if p["needs_ocr"]]

            def _extract_single_pdf_page(page_info: Dict) -> Dict:
                page_num = page_info["page"]
                if page_info["needs_ocr"]:
                    ocr_raw, confidence = ocr_service.extract_text_with_confidence(
                        page_info["image"],
                        page_number=page_num,
                    )
                    cleaned = text_processor.clean_text(ocr_raw or page_info["text"])
                    method = "OCR"
                else:
                    cleaned = text_processor.clean_text(page_info["text"])
                    confidence = None
                    method = "PDF_TEXT"
                return {
                    "page": page_num,
                    "method": method,
                    "confidence": confidence,
                    "text": cleaned,
                }

            if ocr_pages:
                extracted_pages = timer.run(
                    "ocr_and_cleaning",
                    lambda: [_extract_single_pdf_page(p) for p in raw_pages],
                )
            else:
                extracted_pages = timer.run(
                    "text_cleaning",
                    lambda: [_extract_single_pdf_page(p) for p in raw_pages],
                )
        elif ext in {"jpg", "jpeg", "png"}:
            ocr_raw, confidence = timer.run(
                "ocr_processing",
                ocr_service.extract_text_with_confidence,
                file_path,
                page_number=1,
            )
            cleaned = timer.run("text_cleaning", text_processor.clean_text, ocr_raw)
            extracted_pages.append(
                {
                    "page": 1,
                    "method": "OCR",
                    "confidence": confidence,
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
                detail="OCR/PDF extraction could not read any text from the uploaded file. Please upload a clearer image or PDF.",
            )

        chunks = timer.run(
            "text_chunking",
            chunking_service.chunk_pages,
            document_id=document_id,
            extracted_pages=extracted_pages,
        )
        if not chunks:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No valid text chunks could be created from the extracted leaflet.",
            )

        if progress_callback:
            progress_callback("IDENTIFYING")

        combined_preview = "\n\n".join(p["text"] for p in extracted_pages[:2])

        # Run CPU embedding generation and Gemini medicine identification in parallel
        with ThreadPoolExecutor(max_workers=2) as pool:
            emb_future = pool.submit(
                timer.run,
                "embedding_generation",
                embedding_service.generate_embeddings,
                chunks,
            )
            id_future = pool.submit(
                timer.run,
                "medicine_identification",
                medicine_identification_service.identify_from_text,
                combined_preview,
            )
            embeddings = emb_future.result()
            medicine_identification = id_future.result()

        if progress_callback:
            progress_callback("INDEXING")

        embedding_dim = (
            int(embeddings.shape[1]) if embeddings.ndim == 2 and len(embeddings) > 0 else 384
        )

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

        index_meta = timer.run(
            "faiss_indexing",
            vectorstore_service.build_index_for_document,
            document_id=document_id,
            filename=original_filename,
            embedding_model=embedding_service.model_name,
        )

        ocr_confs = [p["confidence"] for p in extracted_pages if p.get("confidence") is not None]
        avg_ocr_conf = round(sum(ocr_confs) / len(ocr_confs), 4) if ocr_confs else None
        document_source_label = (
            "Uploaded Packaging"
            if ext in {"jpg", "jpeg", "png"} and len(chunks) <= 2
            else "Uploaded Leaflet"
        )
        total_seconds = round(time.perf_counter() - total_t0, 3)

        return {
            "success": True,
            "document_id": document_id,
            "filename": original_filename,
            "file_type": ext,
            "document_source_label": document_source_label,
            "extraction_status": "completed",
            "chunking_status": "completed",
            "embedding_status": "completed",
            "indexing_status": "completed",
            "ocr_confidence": avg_ocr_conf,
            "total_pages": len(extracted_pages),
            "total_chunks": len(chunks),
            "total_indexed_chunks": index_meta["total_indexed_chunks"],
            "embedding_dimension": embedding_dim,
            "vector_dimension": index_meta["embedding_dimension"],
            "medicine_identification": medicine_identification,
            "extracted_text": extracted_pages,
            "timings": timer.stages,
            "total_processing_seconds": total_seconds,
            "message": "Medicine leaflet extracted, chunked, embedded, and indexed in FAISS successfully.",
        }


document_service = DocumentService()
