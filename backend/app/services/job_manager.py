import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import logging
from pathlib import Path
import time
from typing import Dict, List, Optional
import uuid

from app.database.mongodb import db_manager
from app.models.document import DocumentMetadata
from app.services.document_service import document_service
from app.services.medicine_intelligence_service import medicine_intelligence_service

logger = logging.getLogger(__name__)

VALID_JOB_STATES = {
    "UPLOADED",
    "EXTRACTING",
    "IDENTIFYING",
    "INDEXING",
    "GENERATING_SUMMARY",
    "EXTRACTING_PRECAUTIONS",
    "COMPLETED",
    "FAILED",
}


class JobManager:
    """
    Lightweight background document-processing job registry.
    Runs extraction, identification, indexing, summary generation,
    and precaution extraction asynchronously without blocking HTTP uploads.
    """

    def __init__(self):
        self._jobs: Dict[str, Dict] = {}

    def create_job(
        self,
        document_id: str,
        file_path: Path,
        file_ext: str,
        filename: str,
        user_id: str,
        file_size_bytes: int,
    ) -> Dict:
        job_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        job = {
            "processing_id": job_id,
            "document_id": document_id,
            "filename": filename,
            "file_ext": file_ext,
            "file_path": str(file_path),
            "user_id": user_id,
            "file_size_bytes": file_size_bytes,
            "status": "UPLOADED",
            "completed_stages": ["UPLOADED"],
            "timings": [],
            "error": None,
            "result": None,
            "created_at": now,
            "updated_at": now,
        }
        self._jobs[job_id] = job
        return job

    def get_job(self, job_id: str) -> Optional[Dict]:
        job = self._jobs.get(job_id)
        if not job:
            return None
        return {
            "processing_id": job["processing_id"],
            "document_id": job["document_id"],
            "filename": job["filename"],
            "status": job["status"],
            "completed_stages": list(job["completed_stages"]),
            "timings": list(job["timings"]),
            "error": job["error"],
            "result": job["result"],
            "created_at": job["created_at"],
            "updated_at": job["updated_at"],
        }

    def _set_state(self, job_id: str, state: str) -> None:
        job = self._jobs.get(job_id)
        if not job or state not in VALID_JOB_STATES:
            return
        job["status"] = state
        if state not in job["completed_stages"] and state not in ("FAILED",):
            job["completed_stages"].append(state)
        job["updated_at"] = datetime.now(timezone.utc).isoformat()

    async def run_job(self, job_id: str) -> None:
        job = self._jobs.get(job_id)
        if not job:
            return

        job["error"] = None
        doc_id = job["document_id"]
        t_start = time.perf_counter()

        try:
            result = await asyncio.to_thread(
                document_service.process_document,
                Path(job["file_path"]),
                job["file_ext"],
                doc_id,
                job["filename"],
                lambda st: self._set_state(job_id, st),
            )

            # Pre-generate Medicine Summary & Precaution Highlights in parallel off the event loop
            self._set_state(job_id, "GENERATING_SUMMARY")
            t_intel = time.perf_counter()

            def _run_summary_and_warnings():
                with ThreadPoolExecutor(max_workers=2) as pool:
                    sum_fut = pool.submit(
                        medicine_intelligence_service.generate_medicine_summary,
                        doc_id,
                        "en",
                    )
                    warn_fut = pool.submit(
                        medicine_intelligence_service.extract_document_warnings,
                        doc_id,
                        "en",
                    )
                    s_res = sum_fut.result()
                    self._set_state(job_id, "EXTRACTING_PRECAUTIONS")
                    w_res = warn_fut.result()
                    return s_res, w_res

            sum_res, warn_res = await asyncio.to_thread(_run_summary_and_warnings)

            intel_dur = round(time.perf_counter() - t_intel, 3)
            result["timings"].append({
                "stage": "summary_and_precautions",
                "started_at": datetime.now(timezone.utc).isoformat(),
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "duration_seconds": intel_dur,
                "success": True,
            })
            result["total_processing_seconds"] = round(time.perf_counter() - t_start, 3)
            result["summary_precomputed"] = sum_res.get("summary_status")
            result["warnings_precomputed"] = warn_res.get("warnings_status")

            methods = {page["method"] for page in result["extracted_text"]}
            extraction_method = "+".join(sorted(methods))
            preview_text = result["extracted_text"][0]["text"][:240] if result["extracted_text"] else ""
            med_name = (
                (result.get("medicine_identification") or {}).get("brand_name")
                or (result.get("medicine_identification") or {}).get("medicine_name")
                or job["filename"].rsplit(".", 1)[0].replace("_", " ").replace("-", " ").title()
            )

            doc_meta = DocumentMetadata(
                document_id=doc_id,
                user_id=job["user_id"],
                filename=job["filename"],
                medicine_name=med_name,
                file_type=result["file_type"].upper(),
                file_size_bytes=job["file_size_bytes"],
                total_pages=result["total_pages"],
                total_chunks=result["total_chunks"],
                extraction_method=extraction_method,
                uploaded_at=datetime.now(timezone.utc),
                preview_text=preview_text,
            )
            await db_manager.save_document(doc_meta)
            result["stored_in_db"] = db_manager.connected

            job["timings"] = result["timings"]
            job["result"] = result
            self._set_state(job_id, "COMPLETED")
        except Exception as exc:
            logger.exception("Background job %s failed for document %s: %s", job_id, doc_id, exc)
            detail = getattr(exc, "detail", None) or str(exc) or "Document processing failed."
            job["error"] = str(detail)
            self._set_state(job_id, "FAILED")


job_manager = JobManager()
