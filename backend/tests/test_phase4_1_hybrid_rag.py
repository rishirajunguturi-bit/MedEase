import sys
from pathlib import Path
from unittest.mock import patch

import fitz
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app
from app.services.llm_service import LLMServiceError

client = TestClient(app)


def _create_complete_fictional_leaflet() -> bytes:
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "MEDEASE FICTIONAL TABLETS 500mg\n"
            "Manufactured by MedEase Fictional Pharma Labs\n\n"
            "1. Uses: Temporary relief of mild headache and fever.\n"
            "2. Side effects: May cause mild nausea or dizziness."
        ),
        fontsize=11,
    )
    return doc.tobytes()


def _create_real_strip_pdf() -> bytes:
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "Pacimol-500\n"
            "Each uncoated tablet contains: Paracetamol IP 500 mg\n"
            "Manufactured by: Ipca Laboratories Ltd."
        ),
        fontsize=12,
    )
    return doc.tobytes()


def test_complete_fictional_leaflet_uses_uploaded_source_only():
    up = client.post(
        "/api/upload",
        files={"file": ("fictional_leaflet.pdf", _create_complete_fictional_leaflet(), "application/pdf")},
    )
    assert up.status_code == 200
    doc_id = up.json()["document_id"]

    # Answered by uploaded leaflet
    res = client.post(
        "/api/ask",
        json={"document_id": doc_id, "question": "What is this medicine used for?", "top_k": 5},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["answer_status"] == "success"
    assert data["source_origin"] == "uploaded_leaflet"
    assert all(s["source_type"] == "leaflet" for s in data["information_sources"])

    # Unmentioned topic -> must NOT look up fictional medicine externally
    res_missing = client.post(
        "/api/ask",
        json={"document_id": doc_id, "question": "What is its price on Mars?", "top_k": 5},
    )
    assert res_missing.status_code == 200
    assert res_missing.json()["answer_status"] == "insufficient_context"
    assert res_missing.json()["source_origin"] == "none"


def test_incomplete_medicine_name_requests_confirmation():
    res = client.post("/api/identify-medicine", json={"text": "Tab XYZ"})
    assert res.status_code == 200
    data = res.json()
    assert data["needs_confirmation"] is True
    assert data["identification_status"] in ("ambiguous", "unidentified")


def test_real_strip_hybrid_rag_external_retrieval():
    up = client.post(
        "/api/upload",
        files={"file": ("pacimol_strip.pdf", _create_real_strip_pdf(), "application/pdf")},
    )
    assert up.status_code == 200
    up_data = up.json()
    doc_id = up_data["document_id"]
    med = up_data["medicine_identification"]
    assert med is not None
    assert "paracetamol" in (med.get("active_ingredient") or "").lower()

    # Confirm medicine details explicitly via /api/identify-medicine
    conf = client.post(
        "/api/identify-medicine",
        json={
            "document_id": doc_id,
            "confirmed_medicine_name": "Pacimol-500",
            "confirmed_active_ingredient": "Paracetamol",
            "confirmed_strength": "500 mg",
            "confirmed_manufacturer": "Ipca",
        },
    )
    assert conf.status_code == 200
    assert conf.json()["needs_confirmation"] is False

    # Ask about uses (not printed on the strip -> triggers external retrieval)
    res = client.post(
        "/api/ask",
        json={"document_id": doc_id, "question": "What is this medicine used for?", "top_k": 5},
    )
    assert res.status_code == 200
    ans = res.json()
    assert ans["answer_status"] == "external_success"
    assert ans["source_origin"] == "external_medical_info"
    assert ans["sources"] == []  # Never attribute external info to uploaded leaflet
    assert all(s["source_type"] == "external" for s in ans["information_sources"])
    print("\n[Hybrid External Answer]", ans["answer"][:220])
    print("[External Sources]", ans["information_sources"][:2])


def test_external_unavailable_and_gemini_failure_handling():
    up = client.post(
        "/api/upload",
        files={"file": ("strip2.pdf", _create_real_strip_pdf(), "application/pdf")},
    )
    doc_id = up.json()["document_id"]
    client.post(
        "/api/identify-medicine",
        json={
            "document_id": doc_id,
            "confirmed_medicine_name": "Pacimol-500",
            "confirmed_active_ingredient": "Paracetamol",
            "confirmed_strength": "500 mg",
        },
    )

    with patch(
        "app.services.external_medicine_service.external_medicine_service.search_external_medicine_info",
        return_value={"status": "unavailable", "answer": "External sources unavailable.", "sources": []},
    ):
        res = client.post(
            "/api/ask",
            json={"document_id": doc_id, "question": "What are the side effects?", "top_k": 5},
        )
        assert res.status_code == 200
        assert res.json()["answer_status"] == "insufficient_context"

    with patch(
        "app.services.llm_service.llm_service.generate_answer",
        side_effect=LLMServiceError("Simulated rate limit", status_code=429),
    ):
        err = client.post(
            "/api/ask",
            json={"document_id": doc_id, "question": "Paracetamol 500 mg", "top_k": 5},
        )
        assert err.status_code == 429
