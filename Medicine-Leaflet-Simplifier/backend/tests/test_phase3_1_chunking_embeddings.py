import json
import sys
from pathlib import Path

import fitz
import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings
from app.main import app
from app.services.chunking_service import chunking_service
from app.services.embedding_service import embedding_service
from app.utils.metadata_manager import MetadataManager

client = TestClient(app)


def test_chunking_preserves_page_boundaries_and_medical_text():
    pages = [
        {
            "page": 1,
            "method": "PDF_TEXT",
            "text": (
                "AMOXICILLIN 500mg CAPSULES. "
                "Dosage: Take 1 capsule every 8 hours for 7 days. "
                + ("Do not exceed 1500mg per day. " * 20)
            ),
        },
        {
            "page": 2,
            "method": "OCR",
            "text": "Warning: Seek urgent medical care if severe skin rash or swelling occurs.",
        },
    ]

    chunks = chunking_service.chunk_pages(
        document_id="doc_test_001",
        extracted_pages=pages,
        chunk_size=300,
        chunk_overlap=50,
    )

    assert len(chunks) >= 3
    assert chunks[0]["chunk_id"] == "chunk_001"
    assert all(c["document_id"] == "doc_test_001" for c in chunks)

    page1_chunks = [c for c in chunks if c["page_number"] == 1]
    page2_chunks = [c for c in chunks if c["page_number"] == 2]
    assert len(page1_chunks) >= 2
    assert len(page2_chunks) == 1
    assert page2_chunks[0]["extraction_method"] == "OCR"
    assert "AMOXICILLIN 500mg" in page1_chunks[0]["text"]
    assert "severe skin rash" in page2_chunks[0]["text"]


def test_embedding_service_384_dim_and_empty_handling():
    empty_vecs = embedding_service.generate_embeddings(["", "   "])
    assert empty_vecs.shape == (0, 384)

    vecs = embedding_service.generate_embeddings(
        [
            "Possible side effects include nausea and skin irritation.",
            "Store below 25 degrees Celsius away from moisture.",
        ]
    )
    assert vecs.shape == (2, 384)
    assert vecs.dtype == np.float32
    # Check L2 normalization (~1.0)
    norms = np.linalg.norm(vecs, axis=1)
    assert np.allclose(norms, 1.0, atol=1e-4)


def test_metadata_manager_save_and_replace(tmp_path):
    manager = MetadataManager(base_dir=tmp_path)
    chunks = [
        {
            "chunk_id": "chunk_001",
            "document_id": "doc_abc",
            "page_number": 1,
            "extraction_method": "PDF_TEXT",
            "text": "Paracetamol 500mg tablets for pain and fever.",
        }
    ]
    embeddings = np.ones((1, 384), dtype=np.float32)

    meta = manager.save_processed_document(
        document_id="doc_abc",
        filename="leaflet.pdf",
        total_pages=1,
        chunks=chunks,
        embeddings=embeddings,
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        embedding_dimension=384,
    )
    assert meta["total_chunks"] == 1
    assert meta["embedding_model"] == "all-MiniLM-L6-v2"
    assert (tmp_path / "doc_abc" / "chunks.json").exists()
    assert (tmp_path / "doc_abc" / "embeddings.npy").exists()
    assert (tmp_path / "doc_abc" / "metadata.json").exists()

    loaded_emb = np.load(tmp_path / "doc_abc" / "embeddings.npy")
    assert loaded_emb.shape == (1, 384)


def test_upload_pipeline_produces_chunks_and_embeddings():
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        (
            "IBUPROFEN 400mg TABLETS\n"
            "Uses: Relief of mild to moderate pain, headache, and fever.\n"
            "Warnings: Do not take if you have a history of stomach ulcers.\n"
            "Possible side effects: Nausea, indigestion, dizziness."
        ),
        fontsize=11,
    )
    pdf_bytes = doc.tobytes()

    res = client.post(
        "/api/upload",
        files={"file": ("ibuprofen_leaflet.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["extraction_status"] == "completed"
    assert data["chunking_status"] == "completed"
    assert data["embedding_status"] == "completed"
    assert data["total_pages"] == 1
    assert data["total_chunks"] >= 1
    assert data["embedding_dimension"] == 384

    doc_dir = settings.PROCESSED_DIR / data["document_id"]
    assert (doc_dir / "chunks.json").exists()
    assert (doc_dir / "embeddings.npy").exists()
    assert (doc_dir / "metadata.json").exists()

    with open(doc_dir / "metadata.json", "r", encoding="utf-8") as f:
        saved_meta = json.load(f)
    assert saved_meta["total_chunks"] == data["total_chunks"]
    assert saved_meta["embedding_dimension"] == 384
