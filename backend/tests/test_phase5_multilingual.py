import sys
from pathlib import Path
from unittest.mock import patch

import fitz
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app
from app.services.translation_service import TranslationServiceError, translation_service

client = TestClient(app)


def _create_fictional_leaflet_pdf() -> bytes:
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "MEDEASE FICTIONAL TABLETS 500mg\n"
            "Manufactured by MedEase Fictional Pharma Labs\n\n"
            "1. Uses: Temporary relief of headache and fever.\n"
            "2. Possible side effects: Nausea and dizziness.\n"
            "3. Warnings: Do not exceed 4 tablets (2000mg) in 24 hours. "
            "Do not take if you have severe liver disease."
        ),
        fontsize=11,
    )
    return doc.tobytes()


def test_language_detection_and_validation():
    assert translation_service.detect_language("What are the side effects?") == "en"
    assert translation_service.detect_language("ఈ మందు వల్ల కలిగే దుష్ప్రభావాలు ఏమిటి?") == "te"
    assert translation_service.detect_language("इस दवा के दुष्प्रभाव क्या हैं?") == "hi"
    assert translation_service.detect_language("இந்த மருந்தின் பக்க விளைவுகள் என்ன?") == "ta"
    assert translation_service.detect_language("ಈ ಔಷಧಿಯ ಅಡ್ಡಪರಿಣಾಮಗಳು ಯಾವುವು?") == "kn"

    assert translation_service.normalize_language("te") == ("te", "Telugu")
    assert translation_service.normalize_language("Hindi") == ("hi", "Hindi")


def test_unsupported_language_rejected():
    res = client.post(
        "/api/ask",
        json={"document_id": "any-id", "question": "Uses?", "language": "fr"},
    )
    assert res.status_code == 400
    assert "Unsupported language" in res.json()["detail"]


def test_all_five_languages_and_citation_preservation():
    up = client.post(
        "/api/upload",
        files={"file": ("multilingual_fictional.pdf", _create_fictional_leaflet_pdf(), "application/pdf")},
    )
    assert up.status_code == 200
    doc_id = up.json()["document_id"]

    test_cases = [
        ("en", "What are the possible side effects?"),
        ("te", "ఈ మందు వల్ల కలిగే దుష్ప్రభావాలు ఏమిటి?"),
        ("hi", "इस दवा के दुष्प्रभाव क्या हैं?"),
        ("ta", "இந்த மருந்தின் பக்க விளைவுகள் என்ன?"),
        ("kn", "ಈ ಔಷಧಿಯ ಅಡ್ಡಪರಿಣಾಮಗಳು ಯಾವುವು?"),
    ]

    for lang_code, question in test_cases:
        res = client.post(
            "/api/ask",
            json={"document_id": doc_id, "question": question, "language": lang_code, "top_k": 5},
        )
        assert res.status_code == 200, f"Failed for {lang_code}: {res.text}"
        data = res.json()
        assert data["language"] == lang_code
        assert data["answer_status"] == "success"
        assert len(data["answer"]) > 10
        assert len(data["sources"]) >= 1
        # Original page numbers and chunk IDs remain intact
        assert data["sources"][0]["page_number"] == 1
        assert data["sources"][0]["chunk_id"].startswith("chunk_")
        print(f"\n[{lang_code.upper()}] {data['answer'][:140]}")


def test_translation_failure_preserves_english_answer():
    up = client.post(
        "/api/upload",
        files={"file": ("fallback_fictional.pdf", _create_fictional_leaflet_pdf(), "application/pdf")},
    )
    doc_id = up.json()["document_id"]

    with patch(
        "app.services.translation_service.translation_service.translate_explanation",
        side_effect=TranslationServiceError("Simulated translation outage", status_code=502),
    ):
        res = client.post(
            "/api/ask",
            json={
                "document_id": doc_id,
                "question": "What are the warnings?",
                "language": "te",
                "top_k": 5,
            },
        )
        assert res.status_code == 200
        data = res.json()
        assert data["translation_fallback"] is True
        assert data["translation_notice"] is not None
        assert data["english_answer"] is not None
        assert data["answer"] == data["english_answer"]
