import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import fitz
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app
from app.services.external_medicine_service import external_medicine_service
from app.services.medicine_identification_service import medicine_identification_service


def test_task1_routing_and_mongodb_history_roundtrip():
    doc = fitz.open()
    p = doc.new_page()
    p.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "MEDEASE FICTIONAL TABLETS 500mg\n"
            "Manufactured by MedEase Fictional Pharma Labs\n"
            "Uses: Relieves mild headache and fever."
        ),
        fontsize=11,
    )
    pdf_bytes = doc.tobytes()

    with TestClient(app) as client:
        # Duplicate /api/chat should no longer exist
        dup_res = client.post("/api/chat", json={})
        assert dup_res.status_code == 404

        up = client.post(
            "/api/upload",
            files={"file": ("stage_a_test.pdf", pdf_bytes, "application/pdf")},
        )
        assert up.status_code == 200
        doc_id = up.json()["document_id"]

        ask_res = client.post(
            "/api/ask",
            json={"document_id": doc_id, "question": "What is this medicine used for?", "language": "en"},
        )
        assert ask_res.status_code == 200
        assert ask_res.json()["answer_status"] == "success"

        hist_res = client.get("/api/history", params={"document_id": doc_id})
        assert hist_res.status_code == 200
        msgs = hist_res.json()["messages"]
        assert len(msgs) >= 1
        assert msgs[-1]["question"] == "What is this medicine used for?"


def test_task3_external_source_validation_rejects_unverified_text():
    fake_response = SimpleNamespace(
        text="Some ungrounded medical claim without any source URLs.",
        candidates=[SimpleNamespace(grounding_metadata=SimpleNamespace(grounding_chunks=[]))],
    )

    with patch.object(external_medicine_service, "_get_client") as mock_client, patch.object(
        external_medicine_service, "_search_openfda_fallback", return_value=None
    ):
        mock_client.return_value.models.generate_content.return_value = fake_response
        res = external_medicine_service.search_external_medicine_info(
            question="What are the side effects?",
            medicine_name="TestMed",
            active_ingredient="TestIngredient",
            strength="100 mg",
        )
        assert res["status"] == "unavailable"
        assert res["source_verified"] is False
        assert res["sources"] == []


def test_task4_strict_medicine_identity_distinguishes_fields():
    res = medicine_identification_service._fallback_regex_identify(
        "Pacimol-500 Tablets Paracetamol 500 mg"
    )
    assert res["active_ingredient"] == "Paracetamol"
    assert res["strength"] == "500 mg"
    assert "Tablet" in (res["dosage_form"] or "")
    assert "manufacturer" in res["missing_fields"]
    assert res["needs_confirmation"] is True
