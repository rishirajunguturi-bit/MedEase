import sys
from pathlib import Path
from unittest.mock import patch

import fitz
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app
from app.services.llm_service import LLMServiceError

client = TestClient(app)


def _create_fictional_sample_leaflet_pdf() -> bytes:
    """Create a multi-page fictional sample tablet leaflet for Phase 4 software testing."""
    doc = fitz.open()

    # Page 1: Uses & Dosage
    p1 = doc.new_page()
    p1.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "MEDEASE TEST TABLETS 500mg (Fictional Testing Medicine)\n\n"
            "1. What MedEase Test Tablets are used for\n"
            "MedEase Test Tablets are used for the temporary relief of mild to moderate pain "
            "(such as headache, toothache, and muscle pain) and to reduce fever.\n\n"
            "2. Dosage instructions\n"
            "Adults and children aged 12 years and over: Take 1 tablet every 6 hours as needed. "
            "Do not take more than 4 tablets (2000mg) in 24 hours."
        ),
        fontsize=11,
    )

    # Page 2: Warnings, Precautions, Interactions, Pregnancy
    p2 = doc.new_page()
    p2.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "3. Warnings and precautions\n"
            "Do not take this medicine if you have severe liver disease or are allergic to any "
            "ingredient in this tablet. Precaution: Avoid drinking alcohol while taking this medicine "
            "and do not combine with other fever reducers.\n\n"
            "4. Drug interactions\n"
            "Tell your doctor or pharmacist if you take blood thinners such as warfarin or "
            "seizure medications, as interactions may occur.\n\n"
            "5. Pregnancy and breastfeeding\n"
            "If you are pregnant or breastfeeding, consult your doctor before taking this medicine."
        ),
        fontsize=11,
    )

    # Page 3: Side effects, Storage, Manufacturer
    p3 = doc.new_page()
    p3.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "6. Possible side effects\n"
            "Possible side effects include nausea, mild stomach upset, dizziness, or skin rash. "
            "Seek urgent medical care if you experience swelling of the face or difficulty breathing.\n\n"
            "7. How to store this medicine\n"
            "Store below 25 degrees Celsius in a dry place away from direct sunlight and out of "
            "reach of children.\n\n"
            "8. Manufacturer\n"
            "Manufactured by MedEase Fictional Pharma Labs Ltd., Hyderabad."
        ),
        fontsize=11,
    )

    return doc.tobytes()


SAMPLE_QUESTIONS = [
    "What is this medicine used for?",
    "What warnings are mentioned in the leaflet?",
    "What are the possible side effects?",
    "What precautions should I follow?",
    "What should I know about interactions?",
    "How should this medicine be stored?",
    "Does the leaflet mention dosage instructions?",
    "Is there any information about pregnancy?",
    "What is the manufacturer?",
    "Tell me something that is not mentioned anywhere in the leaflet, like its price in Mars.",
]


def test_phase4_all_10_questions_and_error_handling():
    pdf_bytes = _create_fictional_sample_leaflet_pdf()
    up = client.post(
        "/api/upload",
        files={"file": ("fictional_sample_leaflet.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 200
    doc_id = up.json()["document_id"]

    # Test all 10 questions
    for idx, q in enumerate(SAMPLE_QUESTIONS, start=1):
        res = client.post(
            "/api/ask",
            json={"document_id": doc_id, "question": q, "top_k": 5},
        )
        assert res.status_code == 200, f"Q{idx} failed: {res.text}"
        body = res.json()
        assert body["document_id"] == doc_id
        assert body["answer_status"] in ("success", "insufficient_context")
        assert len(body["answer"]) > 10
        if body["answer_status"] == "success":
            assert all(s["page_number"] in (1, 2, 3) for s in body["sources"])
        print(f"\n[Q{idx}] {q}\n[Status] {body['answer_status']}\n[Answer] {body['answer'][:220]}...")

    # Test invalid document_id -> 404
    bad_doc = client.post(
        "/api/ask",
        json={"document_id": "invalid-doc-id", "question": "What is it used for?", "top_k": 5},
    )
    assert bad_doc.status_code == 404

    # Test empty question -> 400
    empty_q = client.post(
        "/api/ask",
        json={"document_id": doc_id, "question": "   ", "top_k": 5},
    )
    assert empty_q.status_code == 400

    # Test Gemini failure does not crash FastAPI
    with patch(
        "app.services.llm_service.llm_service.generate_answer",
        side_effect=LLMServiceError("Simulated Gemini rate limit", status_code=429),
    ):
        err_res = client.post(
            "/api/ask",
            json={"document_id": doc_id, "question": "What is this medicine used for?", "top_k": 5},
        )
        assert err_res.status_code == 429
        assert "rate limit" in err_res.json()["detail"].lower()
