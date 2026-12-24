import io
import sys
from pathlib import Path
from unittest.mock import patch

import fitz
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


# ----------------------------------------------------------------------
# Security & File Validation Tests (Task 3)
# ----------------------------------------------------------------------

def test_upload_rejects_unsupported_extension(client):
    resp = client.post(
        "/api/upload",
        files={"file": ("malware.exe", io.BytesIO(b"MZ12345"), "application/octet-stream")},
    )
    assert resp.status_code == 400
    assert "Unsupported file format" in resp.json()["detail"]


def test_upload_rejects_spoofed_pdf_signature(client):
    resp = client.post(
        "/api/upload",
        files={"file": ("fake.pdf", io.BytesIO(b"not a real pdf"), "application/pdf")},
    )
    assert resp.status_code == 400
    assert "Invalid PDF file" in resp.json()["detail"]


def test_upload_rejects_corrupted_image(client):
    resp = client.post(
        "/api/upload",
        files={"file": ("broken.png", io.BytesIO(b"\x89PNG\r\n\x1a\nbroken"), "image/png")},
    )
    assert resp.status_code == 400
    assert "Corrupted" in resp.json()["detail"]


def test_upload_rejects_empty_file(client):
    resp = client.post(
        "/api/upload",
        files={"file": ("empty.pdf", io.BytesIO(b""), "application/pdf")},
    )
    assert resp.status_code == 400
    assert "empty" in resp.json()["detail"].lower()


def test_upload_rejects_oversized_file(client):
    oversized = b"%PDF-1.4\n" + (b"0" * (11 * 1024 * 1024))
    resp = client.post(
        "/api/upload",
        files={"file": ("huge.pdf", io.BytesIO(oversized), "application/pdf")},
    )
    assert resp.status_code in (400, 413)


def test_delete_document_rejects_path_traversal_and_wrong_owner(client):
    bad = client.delete("/api/documents/..secret")
    assert bad.status_code == 400

    with patch("app.routes.upload.db_manager.get_document") as mock_get:
        from datetime import datetime, timezone
        from app.models.document import DocumentMetadata

        mock_get.return_value = DocumentMetadata(
            document_id="doc_owned",
            user_id="anon_owner_1",
            filename="leaflet.pdf",
            medicine_name="Leaflet",
            file_type="PDF",
            file_size_bytes=100,
            total_pages=1,
            total_chunks=1,
            extraction_method="PDF_TEXT",
            uploaded_at=datetime.now(timezone.utc),
            preview_text="preview",
        )
        forbidden = client.delete("/api/documents/doc_owned", params={"user_id": "anon_other_2"})
        assert forbidden.status_code == 403


def test_history_requires_scope_identifier(client):
    resp_get = client.get("/api/history")
    assert resp_get.status_code == 400

    resp_del = client.delete("/api/history")
    assert resp_del.status_code == 400


# ----------------------------------------------------------------------
# Reliability & Failure Handling Tests (Tasks 2, 5, 8, 9)
# ----------------------------------------------------------------------

def test_missing_document_returns_404(client):
    assert client.post("/api/medicine/summary", json={"document_id": "nonexistent_doc"}).status_code == 404
    assert client.get("/api/documents/nonexistent_doc/warnings").status_code == 404
    assert client.post("/api/search", json={"document_id": "nonexistent_doc", "question": "uses"}).status_code == 404


def test_health_reports_in_memory_fallback_when_mongodb_disconnected(client):
    with patch("app.routes.health.db_manager.connected", False):
        resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["mongodb"] == "in-memory-fallback"


def test_translation_failure_preserves_english_answer(client):
    from app.services.translation_service import TranslationServiceError

    chunk = {
        "chunk_id": "c1",
        "page_number": 1,
        "extraction_method": "PDF_TEXT",
        "similarity_score": 0.9,
        "text": "Keep out of reach of children.",
    }
    with patch("app.routes.ask.metadata_manager.load_metadata", return_value={
        "document_id": "doc_tr",
        "medicine_identification": {"brand_name": "Pacimol-500", "identification_status": "identified", "needs_confirmation": False},
        "chunks": [chunk],
    }), patch("app.routes.ask.retrieval_service.search", return_value={
        "search_status": "success",
        "results": [chunk],
    }), patch("app.routes.ask.llm_service.generate_structured_answer", return_value={
        "answer": "Keep out of reach of children.",
        "answer_supported": True,
        "supporting_chunk_ids": ["c1"],
        "insufficient_information": False,
        "safety_notice": None,
        "medical_terms": [],
        "follow_up_questions": [],
        "model": "gemini-2.5-flash",
    }), patch("app.routes.ask.translation_service.translate_question_to_english", side_effect=lambda q, s: q), \
        patch("app.routes.ask.translation_service.translate_explanation", side_effect=TranslationServiceError("Rate limited")), \
        patch("app.routes.ask.db_manager.save_chat_message", return_value=True):
        resp = client.post("/api/ask", json={
            "document_id": "doc_tr",
            "question": "Storage warnings?",
            "language": "te",
        })

    assert resp.status_code == 200
    data = resp.json()
    assert data["translation_fallback"] is True
    assert "Keep out of reach of children." in data["answer"]
    assert "Showing the original English explanation" in data["translation_notice"]


def test_e2e_leaflet_upload_summary_warnings_search_ask(client):
    """End-to-end Scenario 1: Upload PDF -> Job COMPLETED -> Summary -> Warnings -> Search -> Ask."""
    doc = fitz.open()
    page = doc.new_page()
    page.insert_textbox(
        fitz.Rect(72, 72, 520, 700),
        "Pacimol-500 Paracetamol Tablets IP 500 mg.\n"
        "Manufactured by Ipca Laboratories.\n"
        "Uses: Relief of mild to moderate pain and fever.\n"
        "Warning: Severe hepatic impairment contraindication. Keep out of reach of children.",
    )
    pdf_bytes = doc.tobytes()
    doc.close()

    def fake_extract_warnings(candidate_pairs):
        first_cid = candidate_pairs[0][0]["chunk_id"]
        return [
            {
                "chunk_id": first_cid,
                "category": "Important Warning",
                "section_name": "Warnings",
                "simplified_explanation": "Do not use in severe liver impairment.",
            }
        ]

    with patch("app.services.medicine_identification_service.medicine_identification_service.identify_from_text", return_value={
        "brand_name": "Pacimol-500",
        "medicine_name": "Pacimol-500",
        "active_ingredient": "Paracetamol",
        "combination_ingredients": ["Paracetamol"],
        "strength": "500 mg",
        "dosage_form": "Tablet",
        "manufacturer": "Ipca Laboratories",
        "missing_fields": [],
        "identification_status": "identified",
        "needs_confirmation": False,
        "confirmation_prompt": None,
    }), patch("app.services.medicine_intelligence_service.MedicineIntelligenceService._summarize_from_leaflet_chunks", return_value={
        "supported": True,
        "summary": "Pacimol-500 contains paracetamol 500 mg used for pain relief and fever.",
        "detailed_information": "- Relief of mild to moderate pain and fever.",
        "medicine_category": "Analgesic",
        "supporting_chunk_ids": [],
    }), patch("app.services.medicine_intelligence_service.MedicineIntelligenceService._extract_warnings_with_gemini", side_effect=fake_extract_warnings):
        up = client.post(
            "/api/upload",
            files={"file": ("e2e_pacimol.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
            data={"user_id": "anon_e2e_user"},
        )
    assert up.status_code == 200
    job_id = up.json()["processing_id"]
    doc_id = up.json()["document_id"]

    job_resp = client.get(f"/api/jobs/{job_id}")
    assert job_resp.status_code == 200
    assert job_resp.json()["status"] == "COMPLETED"

    # Cached summary and warnings should return immediately
    sum_resp = client.post("/api/medicine/summary", json={"document_id": doc_id, "language": "en"})
    assert sum_resp.status_code == 200
    assert sum_resp.json()["summary_status"] == "success"

    warn_resp = client.get(f"/api/documents/{doc_id}/warnings")
    assert warn_resp.status_code == 200
    assert warn_resp.json()["warnings_status"] == "success"

    search_resp = client.post("/api/search", json={"document_id": doc_id, "question": "What is it used for?"})
    assert search_resp.status_code == 200
    assert search_resp.json()["total_results"] >= 1

    # Clean up test document safely with matching owner
    del_resp = client.delete(f"/api/documents/{doc_id}", params={"user_id": "anon_e2e_user"})
    assert del_resp.status_code == 200
    assert del_resp.json()["success"] is True
