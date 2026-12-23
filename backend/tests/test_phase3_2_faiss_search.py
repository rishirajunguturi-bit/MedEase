import json
import sys
from pathlib import Path

import fitz
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings
from app.main import app
from app.services.retrieval_service import RetrievalService

client = TestClient(app)


def _create_multi_page_leaflet_pdf() -> bytes:
    doc = fitz.open()

    # Page 1: Uses
    p1 = doc.new_page()
    p1.insert_text(
        (72, 72),
        (
            "MEDEASE SAMPLE TABLETS 500mg (Paracetamol)\n"
            "1. What MedEase Sample Tablets are used for\n"
            "This medicine is used to relieve mild to moderate pain such as headache, "
            "toothache, muscle aches, and to reduce fever."
        ),
        fontsize=11,
    )

    # Page 2: Warnings
    p2 = doc.new_page()
    p2.insert_text(
        (72, 72),
        (
            "2. Warnings and precautions\n"
            "Do not take this medicine if you have severe liver disease or are allergic to paracetamol. "
            "Do not take with any other paracetamol-containing products. "
            "Avoid excessive alcohol consumption while taking this medication."
        ),
        fontsize=11,
    )

    # Page 3: Side effects
    p3 = doc.new_page()
    p3.insert_textbox(
        fitz.Rect(72, 72, 520, 720),
        (
            "3. Possible side effects\n"
            "Like all medicines, this medicine can cause side effects, although not everybody gets them. "
            "Possible side effects include nausea, mild skin rash, or rare allergic reactions."
        ),
        fontsize=11,
    )

    return doc.tobytes()


def _create_second_medicine_pdf() -> bytes:
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text(
        (72, 72),
        (
            "METFORMIN HYDROCHLORIDE 500mg\n"
            "Uses: Used to lower blood glucose levels in adults with type 2 diabetes mellitus."
        ),
        fontsize=11,
    )
    return doc.tobytes()


def test_phase3_2_end_to_end_faiss_workflow():
    # 1-3: Upload PDF -> chunks, embeddings, and document-specific FAISS index created
    pdf1_bytes = _create_multi_page_leaflet_pdf()
    up1 = client.post(
        "/api/upload",
        files={"file": ("sample_tablet_leaflet.pdf", pdf1_bytes, "application/pdf")},
    )
    assert up1.status_code == 200
    d1 = up1.json()
    doc1_id = d1["document_id"]
    assert d1["indexing_status"] == "completed"
    assert d1["total_indexed_chunks"] == d1["total_chunks"]
    assert d1["vector_dimension"] == 384

    idx1_dir = settings.VECTORSTORE_DIR / doc1_id
    assert (idx1_dir / "faiss.index").exists()
    assert (idx1_dir / "index_metadata.json").exists()
    with open(idx1_dir / "index_metadata.json", "r", encoding="utf-8") as f:
        meta1 = json.load(f)
    assert meta1["faiss_index_type"] == "IndexFlatIP"
    assert meta1["total_indexed_chunks"] == d1["total_chunks"]

    # 4 & 7: Search for medicine uses -> retrieves Page 1
    res_uses = client.post(
        "/api/search",
        json={"document_id": doc1_id, "question": "What is this medicine used for?", "top_k": 3},
    )
    assert res_uses.status_code == 200
    uses_data = res_uses.json()
    assert uses_data["search_status"] == "success"
    assert uses_data["total_results"] >= 1
    assert uses_data["results"][0]["page_number"] == 1
    assert "pain" in uses_data["results"][0]["text"].lower()

    # 5 & 7: Search for warnings -> retrieves Page 2
    res_warn = client.post(
        "/api/search",
        json={"document_id": doc1_id, "question": "What are the warnings mentioned?", "top_k": 3},
    )
    assert res_warn.status_code == 200
    warn_data = res_warn.json()
    assert warn_data["search_status"] == "success"
    assert warn_data["results"][0]["page_number"] == 2
    assert "liver" in warn_data["results"][0]["text"].lower()

    # 6 & 7: Search for side effects -> retrieves Page 3
    res_se = client.post(
        "/api/search",
        json={"document_id": doc1_id, "question": "What are the possible side effects?", "top_k": 3},
    )
    assert res_se.status_code == 200
    se_data = res_se.json()
    assert se_data["search_status"] == "success"
    assert se_data["results"][0]["page_number"] == 3
    assert "nausea" in se_data["results"][0]["text"].lower()

    # 8 & 9: Upload second document -> separate index & strict isolation
    pdf2_bytes = _create_second_medicine_pdf()
    up2 = client.post(
        "/api/upload",
        files={"file": ("metformin_leaflet.pdf", pdf2_bytes, "application/pdf")},
    )
    assert up2.status_code == 200
    doc2_id = up2.json()["document_id"]
    assert doc2_id != doc1_id
    assert (settings.VECTORSTORE_DIR / doc2_id / "faiss.index").exists()

    iso_res = client.post(
        "/api/search",
        json={"document_id": doc2_id, "question": "What is this medicine used for?", "top_k": 5},
    )
    assert iso_res.status_code == 200
    iso_texts = " ".join(r["text"].lower() for r in iso_res.json()["results"])
    assert "diabetes" in iso_texts
    assert "paracetamol" not in iso_texts

    # 10: Fresh RetrievalService instance (simulating FastAPI restart) loads persisted index
    fresh_retriever = RetrievalService()
    reloaded = fresh_retriever.search(document_id=doc1_id, question="liver disease warning", top_k=2)
    assert reloaded["search_status"] == "success"
    assert reloaded["results"][0]["page_number"] == 2

    # 11: Invalid document_id & empty question errors
    not_found = client.post(
        "/api/search",
        json={"document_id": "nonexistent-doc-999", "question": "What are the uses?", "top_k": 5},
    )
    assert not_found.status_code == 404

    empty_q = client.post(
        "/api/search",
        json={"document_id": doc1_id, "question": "   ", "top_k": 5},
    )
    assert empty_q.status_code == 400

    # 12: Query with no sufficiently relevant results
    no_match = client.post(
        "/api/search",
        json={
            "document_id": doc1_id,
            "question": "Quantum mechanics orbital resonance",
            "top_k": 5,
            "min_similarity": 0.85,
        },
    )
    assert no_match.status_code == 200
    assert no_match.json()["search_status"] == "no_results"
    assert no_match.json()["total_results"] == 0
