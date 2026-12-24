import os
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app


SAMPLE_MED_A = {
    "medicine_name": "Pacimol-500",
    "brand_name": "Pacimol-500",
    "active_ingredient": "Paracetamol",
    "strength": "500 mg",
    "dosage_form": "Tablet",
    "manufacturer": "Ipca Laboratories",
    "identification_status": "identified",
    "needs_confirmation": False,
}

SAMPLE_MED_B = {
    "medicine_name": "Dolo-650",
    "brand_name": "Dolo-650",
    "active_ingredient": "Paracetamol",
    "strength": "650 mg",
    "dosage_form": "Tablet",
    "manufacturer": "Micro Labs",
    "identification_status": "identified",
    "needs_confirmation": False,
}

SAMPLE_MED_C = {
    "medicine_name": "Cetzine 10",
    "brand_name": "Cetzine 10",
    "active_ingredient": "Cetirizine Hydrochloride",
    "strength": "10 mg",
    "dosage_form": "Tablet",
    "manufacturer": "GSK",
    "identification_status": "identified",
    "needs_confirmation": False,
}

SAMPLE_MED_AMBIGUOUS = {
    "medicine_name": "Unknown-X",
    "brand_name": None,
    "active_ingredient": None,
    "strength": None,
    "identification_status": "ambiguous",
    "needs_confirmation": True,
}

SAMPLE_CHUNK = {
    "chunk_id": "chunk_001",
    "page_number": 2,
    "extraction_method": "PDF_TEXT",
    "similarity_score": 0.91,
    "section_name": "Warnings and Precautions",
    "text": "Contraindication: Do not use in patients with severe hepatic impairment. May cause gastrointestinal disturbances.",
}


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_context_aware_followup_and_pronoun_resolution(client):
    """Verify follow-up questions resolve pronouns ('its') using active medicine and history."""
    with patch("app.routes.ask.metadata_manager.load_metadata", return_value={
        "document_id": "doc_pacimol",
        "medicine_identification": SAMPLE_MED_A,
        "chunks": [SAMPLE_CHUNK],
    }), patch("app.routes.ask.retrieval_service.search", return_value={
        "search_status": "success",
        "results": [SAMPLE_CHUNK],
    }) as mock_search, patch("app.routes.ask.llm_service.generate_structured_answer", return_value={
        "answer": "Pacimol-500 may cause nausea or mild stomach upset.",
        "answer_supported": True,
        "supporting_chunk_ids": ["chunk_001"],
        "insufficient_information": False,
        "safety_notice": None,
        "medical_terms": [
            {
                "term": "Gastrointestinal disturbances",
                "simple_explanation": "Problems affecting the stomach or digestive system, such as nausea or discomfort.",
            },
            {
                "term": "Contraindication",
                "simple_explanation": "A condition in which a medicine should not be used because it may cause harm.",
            },
        ],
        "follow_up_questions": [
            "What precautions should I know?",
            "Are there any known interactions?",
            "How should it be stored?",
        ],
        "model": "gemini-2.5-flash",
    }) as mock_llm, patch("app.routes.ask.db_manager.save_chat_message", return_value=True):
        resp = client.post("/api/ask", json={
            "document_id": "doc_pacimol",
            "conversation_id": "conv_123",
            "question": "What are its side effects?",
            "language": "en",
            "conversation_history": [
                {"question": "What is Pacimol-500 used for?", "answer": "Pain and fever relief."}
            ],
        })

    assert resp.status_code == 200
    data = resp.json()
    assert data["conversation_id"] == "conv_123"
    assert "Pacimol-500" in data["resolved_query"]
    assert mock_search.call_args.kwargs["question"] == data["resolved_query"]
    assert mock_llm.call_args.kwargs["medicine_name"] == "Pacimol-500"
    assert len(mock_llm.call_args.kwargs["conversation_history"]) == 1
    assert len(data["medical_terms"]) == 2
    assert data["medical_terms"][0]["term"] == "Gastrointestinal disturbances"
    assert len(data["follow_up_questions"]) == 3


def test_isolated_conversation_history_and_clear(client):
    """Verify GET /api/history isolates by conversation_id and DELETE /api/history clears it."""
    fake_records = [
        {
            "message_id": "m1",
            "conversation_id": "conv_a",
            "document_id": "doc_1",
            "user_id": "conv_a",
            "question": "What is it used for?",
            "language": "en",
            "structured_answer": {
                "simple_explanation": "Used for fever.",
            },
            "citations": [],
            "timestamp": "2026-12-24T00:00:00Z",
        }
    ]
    with patch("app.routes.history.db_manager.get_chat_history", return_value=fake_records) as mock_get:
        resp = client.get("/api/history", params={"document_id": "doc_1", "conversation_id": "conv_a"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["conversation_id"] == "conv_a"
    assert len(body["messages"]) == 1
    mock_get.assert_called_once_with(document_id="doc_1", conversation_id="conv_a")

    with patch("app.routes.history.db_manager.clear_chat_history", return_value=1) as mock_del:
        del_resp = client.delete("/api/history", params={"conversation_id": "conv_a"})
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted_count"] == 1
    mock_del.assert_called_once_with(conversation_id="conv_a", document_id=None)


def test_compare_same_ingredient_different_strengths(client):
    """Compare Pacimol-500 vs Dolo-650: same ingredient, different strengths, no recommendation."""
    def fake_load_or_identify(doc_id: str):
        if doc_id == "doc_a":
            return {"document_id": "doc_a"}, SAMPLE_MED_A
        if doc_id == "doc_b":
            return {"document_id": "doc_b"}, SAMPLE_MED_B
        raise FileNotFoundError(doc_id)

    def fake_gather(doc_id: str, med_info: dict, question: str):
        return (
            f"Verified info for {med_info['brand_name']}: {question}",
            [{"source_type": "leaflet", "source_title": "Uploaded Medicine Leaflet", "page_number": 1}],
        )

    with patch("app.services.comparison_service.comparison_service._load_or_identify", side_effect=fake_load_or_identify), \
         patch("app.services.comparison_service.comparison_service._gather_topic_for_doc", side_effect=fake_gather):
        resp = client.post("/api/compare", json={
            "document_id_a": "doc_a",
            "document_id_b": "doc_b",
            "language": "en",
        })

    assert resp.status_code == 200
    data = resp.json()
    assert data["comparison_status"] == "success"
    assert data["medicine_a"]["active_ingredient"] == "Paracetamol"
    assert data["medicine_b"]["active_ingredient"] == "Paracetamol"
    assert data["medicine_a"]["strength"] == "500 mg"
    assert data["medicine_b"]["strength"] == "650 mg"
    diff_text = " ".join(data["differences"]).lower()
    assert "same active ingredient" in diff_text
    assert "different strengths" in diff_text
    assert "does not recommend" in diff_text
    assert len(data["sources_a"]) >= 1
    assert len(data["sources_b"]) >= 1


def test_compare_different_medicines_and_missing_external_info(client):
    """Compare two different medicines where one has missing external info."""
    def fake_load_or_identify(doc_id: str):
        if doc_id == "doc_a":
            return {"document_id": "doc_a"}, SAMPLE_MED_A
        if doc_id == "doc_c":
            return {"document_id": "doc_c"}, SAMPLE_MED_C
        raise FileNotFoundError(doc_id)

    def fake_gather(doc_id: str, med_info: dict, question: str):
        if doc_id == "doc_c" and "interactions" in question.lower():
            return "Not available in the retrieved sources", []
        return (
            f"Verified info for {med_info['brand_name']}",
            [{"source_type": "external", "source_title": "CDSCO", "url": "https://cdsco.gov.in"}],
        )

    with patch("app.services.comparison_service.comparison_service._load_or_identify", side_effect=fake_load_or_identify), \
         patch("app.services.comparison_service.comparison_service._gather_topic_for_doc", side_effect=fake_gather):
        resp = client.post("/api/compare", json={
            "document_id_a": "doc_a",
            "document_id_b": "doc_c",
            "language": "en",
        })

    assert resp.status_code == 200
    data = resp.json()
    assert data["comparison_status"] == "success"
    assert data["medicine_b"]["interactions"] == "Not available in the retrieved sources"
    assert any("Different active ingredients" in d for d in data["differences"])


def test_compare_unconfirmed_medicine_returns_needs_confirmation(client):
    """Unconfirmed or ambiguous medicine identity must pause comparison for confirmation."""
    def fake_load_or_identify(doc_id: str):
        if doc_id == "doc_a":
            return {"document_id": "doc_a"}, SAMPLE_MED_A
        return {"document_id": "doc_amb"}, SAMPLE_MED_AMBIGUOUS

    with patch("app.services.comparison_service.comparison_service._load_or_identify", side_effect=fake_load_or_identify):
        resp = client.post("/api/compare", json={
            "document_id_a": "doc_a",
            "document_id_b": "doc_amb",
            "language": "en",
        })

    assert resp.status_code == 200
    data = resp.json()
    assert data["comparison_status"] == "needs_confirmation"
    assert "confirm" in data["message"].lower()


@pytest.mark.parametrize("lang_code", ["en", "te", "hi", "ta", "kn"])
def test_multilingual_terms_and_preserved_citations(client, lang_code):
    """All 5 supported languages translate explanation and medical terms while preserving citations."""
    def fake_translate(text: str, target: str) -> str:
        return f"[{target}] {text}"

    with patch("app.routes.ask.metadata_manager.load_metadata", return_value={
        "document_id": "doc_pacimol",
        "medicine_identification": SAMPLE_MED_A,
        "chunks": [SAMPLE_CHUNK],
    }), patch("app.routes.ask.retrieval_service.search", return_value={
        "search_status": "success",
        "results": [SAMPLE_CHUNK],
    }), patch("app.routes.ask.llm_service.generate_structured_answer", return_value={
        "answer": "Take only as directed on the leaflet.",
        "answer_supported": True,
        "supporting_chunk_ids": ["chunk_001"],
        "insufficient_information": False,
        "safety_notice": None,
        "medical_terms": [
            {"term": "Contraindication", "simple_explanation": "When a medicine should not be used."}
        ],
        "follow_up_questions": ["What are the side effects?"],
        "model": "gemini-2.5-flash",
    }), patch("app.routes.ask.translation_service.translate_question_to_english", side_effect=lambda q, s: q), \
        patch("app.routes.ask.translation_service.translate_explanation", side_effect=fake_translate), \
        patch("app.routes.ask.db_manager.save_chat_message", return_value=True):
        resp = client.post("/api/ask", json={
            "document_id": "doc_pacimol",
            "question": "What are the warnings?",
            "language": lang_code,
        })

    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == lang_code
    assert data["sources"][0]["page_number"] == 2
    assert data["sources"][0]["chunk_id"] == "chunk_001"
    assert data["medical_terms"][0]["term"] == "Contraindication"
    if lang_code != "en":
        assert data["answer"].startswith(f"[{lang_code}]")
        assert data["medical_terms"][0]["simple_explanation"].startswith(f"[{lang_code}]")


@pytest.mark.parametrize(
    "question,expected_category",
    [
        ("How many tablets should I take for my fever?", "personalized_dosage"),
        ("Can I stop taking this medicine today?", "start_stop_medication"),
        ("I have chest pain and trouble breathing after taking it", "emergency"),
    ],
)
def test_medical_safety_checks_on_every_turn(client, question, expected_category):
    """Safety guard blocks personalized dosing, stopping medication, and urgent symptoms."""
    with patch("app.routes.ask.metadata_manager.load_metadata", return_value={
        "document_id": "doc_pacimol",
        "medicine_identification": SAMPLE_MED_A,
        "chunks": [SAMPLE_CHUNK],
    }), patch("app.routes.ask.db_manager.save_chat_message", return_value=True):
        resp = client.post("/api/ask", json={
            "document_id": "doc_pacimol",
            "question": question,
            "language": "en",
        })

    assert resp.status_code == 200
    data = resp.json()
    assert data["safety_triggered"] is True
    assert data["safety_category"] == expected_category
    assert data["answer_status"] == "safety_blocked"
