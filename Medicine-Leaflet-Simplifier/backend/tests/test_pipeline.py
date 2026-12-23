import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.safety_service import safety_service
from app.services.text_processor import text_processor
from app.services.translation_service import translation_service


def test_safety_service_blocks_personalized_dosage_and_emergencies():
    emergency = safety_service.check_query("I have chest pain and trouble breathing after taking this.")
    assert emergency.triggered is True
    assert emergency.category == "emergency"

    personal_dose = safety_service.check_query("How many tablets should I take for my child?")
    assert personal_dose.triggered is True
    assert personal_dose.category == "personalized_dosage"

    stop_med = safety_service.check_query("Should I stop taking this medicine?")
    assert stop_med.triggered is True
    assert stop_med.category == "start_stop_medication"

    diagnosis = safety_service.check_query("Do I have an infection based on these symptoms?")
    assert diagnosis.triggered is True
    assert diagnosis.category == "diagnosis"


def test_safety_service_allows_leaflet_comprehension_questions():
    q1 = safety_service.check_query("What does the leaflet say about dosage?")
    assert q1.triggered is False

    q2 = safety_service.check_query("What are the possible side effects?")
    assert q2.triggered is False


def test_text_processor_preserves_metadata():
    pages = [
        {
            "page_number": 1,
            "text": (
                "AMOXICILLIN 500MG\n"
                "Possible side effects\n"
                "Common side effects include nausea and mild rash.\n"
                "Warnings and precautions\n"
                "Tell your doctor if you are allergic to penicillin."
            ),
        }
    ]
    chunks = text_processor.process_pages(document_id="doc-123", pages=pages)
    assert len(chunks) >= 2
    assert all(c.document_id == "doc-123" for c in chunks)
    assert all(c.page_number == 1 for c in chunks)
    sections = {c.section_name.lower() for c in chunks}
    assert any("side effects" in s for s in sections)
    assert any("warnings" in s for s in sections)


def test_translation_language_validation():
    assert translation_service.validate_language("telugu") == "Telugu"
    assert translation_service.validate_language("Hindi") == "Hindi"
    assert translation_service.validate_language("Tamil") == "Tamil"
    assert translation_service.validate_language("Kannada") == "Kannada"
    assert translation_service.validate_language("English") == "English"
