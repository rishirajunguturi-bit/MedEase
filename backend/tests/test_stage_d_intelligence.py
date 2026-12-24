import sys
from pathlib import Path
from unittest.mock import patch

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
# Feature 1: Automatic Medicine Summary Tests
# ----------------------------------------------------------------------

def test_medicine_summary_from_text_leaflet(client):
    meta = {
        "document_id": "doc_leaflet",
        "medicine_identification": {
            "brand_name": "Pacimol-500",
            "active_ingredient": "Paracetamol",
            "strength": "500 mg",
            "dosage_form": "Tablet",
            "manufacturer": "Ipca Laboratories",
            "identification_status": "identified",
            "needs_confirmation": False,
        },
        "chunks": [
            {
                "chunk_id": "c1",
                "page_number": 1,
                "extraction_method": "PDF_TEXT",
                "text": "Pacimol-500 contains Paracetamol 500 mg used for pain relief and fever reduction.",
            }
        ],
    }
    chunk_result = {
        "chunk_id": "c1",
        "page_number": 1,
        "extraction_method": "PDF_TEXT",
        "similarity_score": 0.92,
        "section_name": "Uses",
        "text": "Pacimol-500 contains Paracetamol 500 mg used for pain relief and fever reduction.",
    }
    with patch("app.services.medicine_intelligence_service.metadata_manager.load_metadata", return_value=meta), \
         patch("app.services.medicine_intelligence_service.retrieval_service._ensure_index_ready"), \
         patch("app.services.medicine_intelligence_service.retrieval_service.search", return_value={
             "search_status": "success",
             "results": [chunk_result],
         }), \
         patch("app.services.medicine_intelligence_service.MedicineIntelligenceService._summarize_from_leaflet_chunks", return_value={
             "supported": True,
             "summary": "Pacimol-500 contains paracetamol, used for pain relief and fever reduction.",
             "detailed_information": "- Used for mild to moderate pain and fever.",
             "medicine_category": "Analgesic and Antipyretic",
             "supporting_chunk_ids": ["c1"],
         }):
        resp = client.post("/api/medicine/summary", json={"document_id": "doc_leaflet", "language": "en"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["summary_status"] == "success"
    assert data["source_origin"] == "uploaded_leaflet"
    assert data["quick_info"]["brand_name"] == "Pacimol-500"
    assert data["quick_info"]["active_ingredient"] == "Paracetamol"
    assert data["quick_info"]["medicine_category"] == "Analgesic and Antipyretic"
    assert data["sources"][0]["page_number"] == 1


def test_medicine_summary_packaging_image_external_fallback(client):
    meta = {
        "document_id": "doc_strip",
        "medicine_identification": {
            "brand_name": "Cetzine 10",
            "active_ingredient": None,
            "strength": "10 mg",
            "dosage_form": "Tablet",
            "manufacturer": "GSK",
            "identification_status": "identified",
            "needs_confirmation": False,
        },
        "chunks": [
            {"chunk_id": "c1", "page_number": 1, "extraction_method": "OCR", "text": "Cetzine 10 mg GSK"}
        ],
    }
    with patch("app.services.medicine_intelligence_service.metadata_manager.load_metadata", return_value=meta), \
         patch("app.services.medicine_intelligence_service.retrieval_service._ensure_index_ready"), \
         patch("app.services.medicine_intelligence_service.retrieval_service.search", return_value={
             "search_status": "no_results",
             "results": [],
         }), \
         patch("app.services.medicine_intelligence_service.external_medicine_service.search_external_medicine_info", return_value={
             "status": "success",
             "answer": "Cetzine 10 is an antihistamine used to relieve allergy symptoms.",
             "sources": [
                 {"source_type": "external", "source_title": "CDSCO", "url": "https://cdsco.gov.in"}
             ],
         }), \
         patch("app.services.medicine_intelligence_service.MedicineIntelligenceService._condense_external_summary", return_value={
             "summary": "Cetzine 10 is an antihistamine used for allergy symptom relief.",
             "detailed_information": "- Relieves sneezing and watery eyes.",
             "medicine_category": "Antihistamine",
         }):
        resp = client.post("/api/medicine/summary", json={"document_id": "doc_strip", "language": "en"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["summary_status"] == "success"
    assert data["source_origin"] == "external_medical_info"
    assert data["quick_info"]["active_ingredient"] == "Not available in the provided information"
    assert data["sources"][0]["source_type"] == "external"


def test_medicine_summary_incomplete_identification_requests_confirmation(client):
    meta = {
        "document_id": "doc_amb",
        "medicine_identification": {
            "brand_name": None,
            "active_ingredient": None,
            "strength": None,
            "identification_status": "ambiguous",
            "needs_confirmation": True,
            "confirmation_prompt": "Please confirm the medicine name before continuing.",
        },
        "chunks": [],
    }
    with patch("app.services.medicine_intelligence_service.metadata_manager.load_metadata", return_value=meta):
        resp = client.post("/api/medicine/summary", json={"document_id": "doc_amb", "language": "en"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["summary_status"] == "needs_confirmation"
    assert data["source_origin"] == "none"


def test_medicine_summary_external_failure_returns_unavailable(client):
    meta = {
        "document_id": "doc_fail",
        "medicine_identification": {
            "brand_name": "RealBrand-50",
            "active_ingredient": "SampleIngredient",
            "strength": "50 mg",
            "identification_status": "identified",
            "needs_confirmation": False,
        },
        "chunks": [],
    }
    with patch("app.services.medicine_intelligence_service.metadata_manager.load_metadata", return_value=meta), \
         patch("app.services.medicine_intelligence_service.retrieval_service._ensure_index_ready", side_effect=FileNotFoundError("no index")), \
         patch("app.services.medicine_intelligence_service.external_medicine_service.search_external_medicine_info", return_value={
             "status": "unavailable",
             "answer": "",
             "sources": [],
         }):
        resp = client.post("/api/medicine/summary", json={"document_id": "doc_fail", "language": "en"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["summary_status"] == "unavailable"
    assert data["quick_info"]["dosage_form"] == "Not available in the provided information"


# ----------------------------------------------------------------------
# Feature 2: AI Symptom Understanding & General Guidance Tests
# ----------------------------------------------------------------------

@pytest.mark.parametrize(
    "symptom_text",
    [
        "I have a headache.",
        "I have a mild fever and cough.",
        "I have been experiencing stomach discomfort.",
    ],
)
def test_symptom_guidance_non_urgent_cases_and_followup(client, symptom_text):
    mock_gemini = {
        "reported_symptoms": [symptom_text],
        "symptom_summary": f"You reported: {symptom_text}",
        "possible_explanations": ["Several common, non-specific causes can contribute to these symptoms."],
        "general_guidance": [
            "Rest and stay well hydrated.",
            "Take 500 mg amoxicillin twice daily.",  # Must be stripped by backend guard!
        ],
        "follow_up_questions": ["How long have you had these symptoms?"],
        "warning_signs": ["High persistent fever or trouble breathing"],
        "urgency_level": "low",
    }
    with patch("app.services.symptom_service.SymptomGuidanceService._call_gemini_symptom_guidance", return_value=mock_gemini):
        resp = client.post("/api/symptoms/analyze", json={"symptoms": symptom_text, "language": "en"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["urgency_level"] == "low"
    assert len(data["follow_up_questions"]) >= 1
    assert not any("amoxicillin" in g.lower() for g in data["general_guidance"])
    assert "does not diagnose" in data["medical_disclaimer"].lower()

    # Follow-up in same session
    with patch("app.services.symptom_service.SymptomGuidanceService._call_gemini_symptom_guidance", return_value={
        "reported_symptoms": [symptom_text, "since yesterday"],
        "symptom_summary": "Symptoms have lasted since yesterday.",
        "possible_explanations": ["Mild viral or self-limiting causes are possible."],
        "general_guidance": ["Continue hydration and monitor your temperature."],
        "follow_up_questions": ["Have you noticed any rash or sore throat?"],
        "warning_signs": ["Difficulty breathing"],
        "urgency_level": "low",
    }):
        fu_resp = client.post("/api/symptoms/follow-up", json={
            "session_id": data["session_id"],
            "reply": "Since yesterday.",
            "language": "en",
        })
    assert fu_resp.status_code == 200
    assert fu_resp.json()["session_id"] == data["session_id"]


@pytest.mark.parametrize(
    "urgent_text",
    [
        "I have a fever and difficulty breathing.",
        "I am experiencing a severe allergic reaction.",
    ],
)
def test_symptom_guidance_urgent_escalation_cannot_be_bypassed(client, urgent_text):
    # Even without Gemini or if Gemini returns low urgency, backend enforces urgent care & 112
    resp = client.post("/api/symptoms/analyze", json={"symptoms": urgent_text, "language": "en"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["urgency_level"] == "urgent"
    assert data["follow_up_questions"] == []
    assert any("112" in g for g in data["general_guidance"])


# ----------------------------------------------------------------------
# Feature 3: Automatic Precaution & Warning Highlights Tests
# ----------------------------------------------------------------------

def test_extract_document_warnings_preserves_pages_and_original_text(client):
    meta = {
        "document_id": "doc_warn",
        "chunks": [
            {
                "chunk_id": "c_contra",
                "page_number": 2,
                "extraction_method": "PDF_TEXT",
                "section_name": "Contraindications",
                "text": "Contraindication: Do not use in patients with severe hepatic impairment.",
            },
            {
                "chunk_id": "c_side",
                "page_number": 3,
                "extraction_method": "PDF_TEXT",
                "section_name": "Side Effects",
                "text": "Possible side effects include nausea, rash, and dizziness.",
            },
        ],
    }
    with patch("app.services.medicine_intelligence_service.metadata_manager.load_metadata", return_value=meta), \
         patch("app.services.medicine_intelligence_service.MedicineIntelligenceService._extract_warnings_with_gemini", return_value=[
             {
                 "chunk_id": "c_contra",
                 "category": "Important Warning",
                 "section_name": "Contraindications",
                 "simplified_explanation": "Do not take this medicine if you have severe liver disease.",
             },
             {
                 "chunk_id": "c_side",
                 "category": "Possible Side Effect",
                 "section_name": "Side Effects",
                 "simplified_explanation": "May cause nausea, skin rash, or dizziness.",
             },
         ]):
        resp = client.get("/api/documents/doc_warn/warnings", params={"language": "en"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["warnings_status"] == "success"
    assert data["total_warnings"] == 2
    assert data["warnings"][0]["page_number"] == 2
    assert "hepatic impairment" in data["warnings"][0]["original_text"]
    assert data["warnings"][1]["category"] == "Possible Side Effect"
    assert data["warnings"][1]["page_number"] == 3


def test_extract_document_warnings_none_found(client):
    meta = {
        "document_id": "doc_plain",
        "chunks": [
            {
                "chunk_id": "c_plain",
                "page_number": 1,
                "extraction_method": "OCR",
                "text": "Manufactured by Sample Pharma Ltd. Batch No. 12345.",
            }
        ],
    }
    with patch("app.services.medicine_intelligence_service.metadata_manager.load_metadata", return_value=meta):
        resp = client.get("/api/documents/doc_plain/warnings")

    assert resp.status_code == 200
    data = resp.json()
    assert data["warnings_status"] == "none_found"
    assert data["warnings"] == []
