import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import fitz
from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app
from app.services.chunking_service import chunking_service
from app.services.external_medicine_service import external_medicine_service
from app.services.llm_service import llm_service
from app.services.medicine_identification_service import medicine_identification_service
from app.services.ocr_service import ocr_service
from app.services.pdf_extractor import pdf_extractor

client = TestClient(app)


def test_task1_pdf_structure_scanned_routing_and_image_preprocessing(tmp_path):
    # 1. Text PDF
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        "WARNINGS AND SPECIAL PRECAUTIONS\nAvoid alcohol while taking this medicine.",
        fontsize=11,
    )
    # Page 2: Blank/scanned page -> needs_ocr=True
    doc.new_page()
    pdf_path = tmp_path / "mixed.pdf"
    doc.save(pdf_path)

    pages = pdf_extractor.extract_pages(pdf_path)
    assert len(pages) == 2
    assert pages[0]["page"] == 1 and pages[0]["needs_ocr"] is False
    assert pages[1]["page"] == 2 and pages[1]["needs_ocr"] is True

    # 2. Image preprocessing (upscale small & downscale oversized)
    tiny = Image.new("RGB", (200, 100), color=(240, 240, 240))
    up_img = ocr_service.preprocess_image(tiny)
    assert max(up_img.size) >= 700

    huge = Image.new("RGB", (3200, 2400), color=(255, 255, 255))
    down_img = ocr_service.preprocess_image(huge)
    assert max(down_img.size) <= 1600


def test_task2_medicine_identification_combination_and_missing_fields():
    combo = medicine_identification_service._fallback_regex_identify(
        "Combiflam Tablets\nParacetamol 325 mg + Ibuprofen 400 mg"
    )
    assert "Paracetamol" in combo["combination_ingredients"]
    assert "Ibuprofen" in combo["combination_ingredients"]
    assert combo["dosage_form"] in ("Tablet", "Tablets")
    assert "manufacturer" in combo["missing_fields"]
    assert combo["needs_confirmation"] is True

    empty_id = medicine_identification_service.identify_from_text("   ")
    assert empty_id["identification_status"] == "unidentified"
    assert empty_id["needs_confirmation"] is True


def test_task3_and_4_section_chunking_and_hybrid_retrieval():
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "1. Uses\nUsed for relief of mild headache and fever.\n\n"
            "2. Warnings and Special Precautions\n"
            "Do not take if you have severe liver disease. Avoid alcohol.\n\n"
            "3. Possible Side Effects\nMay cause nausea or mild dizziness.\n\n"
            "4. Drug Interactions\nConsult your doctor if taking warfarin.\n\n"
            "5. Storage\nStore below 25 degrees Celsius in a dry place."
        ),
        fontsize=11,
    )
    up = client.post(
        "/api/upload",
        files={"file": ("stage_b_leaflet.pdf", doc.tobytes(), "application/pdf")},
    )
    assert up.status_code == 200
    doc_id = up.json()["document_id"]

    # Synonym query: "precautions" -> matches "Warnings and Special Precautions"
    for query, expected_word in [
        ("What is this medicine used for?", "headache"),
        ("What precautions should I take?", "liver"),
        ("What are its possible side effects?", "nausea"),
        ("What interactions are listed?", "warfarin"),
        ("How should it be stored?", "25 degrees"),
    ]:
        res = client.post(
            "/api/search",
            json={"document_id": doc_id, "question": query, "top_k": 3},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["search_status"] == "success"
        combined = " ".join(r["text"].lower() for r in data["results"])
        assert expected_word in combined


def test_task5_evidence_validation_rejects_hallucinated_chunk_ids():
    retrieved = [
        {
            "chunk_id": "chunk_001",
            "page_number": 1,
            "section_name": "Uses",
            "extraction_method": "PDF_TEXT",
            "text": "Used to relieve mild pain.",
        }
    ]

    # Hallucinated chunk_999 must be rejected by backend validator
    bad_json = json.dumps(
        {
            "answer": "Claimed answer",
            "answer_supported": True,
            "supporting_chunk_ids": ["chunk_999"],
            "insufficient_information": False,
            "safety_notice": None,
        }
    )
    with patch.object(llm_service, "_get_client") as mock_client:
        mock_client.return_value.models.generate_content.return_value = SimpleNamespace(text=bad_json)
        res = llm_service.generate_structured_answer("What is it used for?", retrieved)
        assert res["answer_supported"] is False
        assert res["insufficient_information"] is True
        assert res["supporting_chunk_ids"] == []

    # Valid chunk_001 must pass validation
    good_json = json.dumps(
        {
            "answer": "Used to relieve mild pain (Page 1).",
            "answer_supported": True,
            "supporting_chunk_ids": ["chunk_001"],
            "insufficient_information": False,
            "safety_notice": None,
        }
    )
    with patch.object(llm_service, "_get_client") as mock_client:
        mock_client.return_value.models.generate_content.return_value = SimpleNamespace(text=good_json)
        res2 = llm_service.generate_structured_answer("What is it used for?", retrieved)
        assert res2["answer_supported"] is True
        assert res2["supporting_chunk_ids"] == ["chunk_001"]


def test_task6_external_source_validation_and_us_fda_label():
    fake_grounding = SimpleNamespace(
        text="Unsupported external claim",
        candidates=[SimpleNamespace(grounding_metadata=SimpleNamespace(grounding_chunks=[]))],
    )
    with patch.object(external_medicine_service, "_get_client") as mock_client, patch.object(
        external_medicine_service, "_search_openfda_fallback", return_value=None
    ):
        mock_client.return_value.models.generate_content.return_value = fake_grounding
        res = external_medicine_service.search_external_medicine_info(
            question="Uses?",
            medicine_name="TestBrand",
            active_ingredient="TestDrug",
        )
        assert res["status"] == "unavailable"
        assert res["source_verified"] is False
