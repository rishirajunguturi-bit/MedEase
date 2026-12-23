import io
import sys
from pathlib import Path

import fitz  # PyMuPDF
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app

client = TestClient(app)


def _make_text_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text, fontsize=12)
    return doc.tobytes()


def _make_image_bytes(text: str, fmt: str = "PNG") -> bytes:
    img = Image.new("RGB", (700, 220), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.text((30, 50), text, fill=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


def _make_scanned_pdf_bytes(text: str) -> bytes:
    img_bytes = _make_image_bytes(text, fmt="PNG")
    doc = fitz.open()
    page = doc.new_page(width=700, height=220)
    page.insert_image(fitz.Rect(0, 0, 700, 220), stream=img_bytes)
    return doc.tobytes()


def test_root_and_health_and_cors():
    root_res = client.get("/")
    assert root_res.status_code == 200
    assert "Welcome" in root_res.json()["message"]

    health_res = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert health_res.status_code == 200
    assert health_res.json()["status"] == "ok"
    assert health_res.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_1_normal_text_pdf():
    pdf_bytes = _make_text_pdf_bytes(
        "PARACETAMOL 500MG TABLETS\nUses: Relieves mild to moderate pain and reduces fever."
    )
    res = client.post(
        "/api/upload",
        files={"file": ("paracetamol_leaflet.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["file_type"] == "pdf"
    assert data["total_pages"] == 1
    assert data["extraction_status"] == "completed"
    assert data["extracted_text"][0]["page"] == 1
    assert data["extracted_text"][0]["method"] == "PDF_TEXT"
    assert "PARACETAMOL" in data["extracted_text"][0]["text"]


def test_2_scanned_pdf_uses_ocr():
    scanned_bytes = _make_scanned_pdf_bytes("PARACETAMOL 500MG USES PAIN AND FEVER")
    res = client.post(
        "/api/upload",
        files={"file": ("scanned_leaflet.pdf", scanned_bytes, "application/pdf")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["extracted_text"][0]["method"] == "OCR"
    assert len(data["extracted_text"][0]["text"]) > 0


def test_3_jpg_image_ocr():
    jpg_bytes = _make_image_bytes("AMOXICILLIN 500MG WARNINGS", fmt="JPEG")
    res = client.post(
        "/api/upload",
        files={"file": ("leaflet.jpg", jpg_bytes, "image/jpeg")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["file_type"] == "jpg"
    assert data["extracted_text"][0]["method"] == "OCR"
    assert len(data["extracted_text"][0]["text"]) > 0


def test_4_png_image_ocr():
    png_bytes = _make_image_bytes("IBUPROFEN 400MG SIDE EFFECTS", fmt="PNG")
    res = client.post(
        "/api/upload",
        files={"file": ("leaflet.png", png_bytes, "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["file_type"] == "png"
    assert data["extracted_text"][0]["method"] == "OCR"
    assert len(data["extracted_text"][0]["text"]) > 0


def test_5_unsupported_file_rejected():
    res = client.post(
        "/api/upload",
        files={"file": ("notes.txt", b"Plain text file", "text/plain")},
    )
    assert res.status_code == 400
    assert "Unsupported file format" in res.json()["detail"]


def test_6_oversized_file_rejected():
    oversized = b"%PDF-1.4\n" + (b"0" * (10 * 1024 * 1024 + 1024))
    res = client.post(
        "/api/upload",
        files={"file": ("huge.pdf", oversized, "application/pdf")},
    )
    assert res.status_code == 413
    assert "10 MB" in res.json()["detail"]


def test_7_empty_and_corrupted_pdf_rejected():
    empty_res = client.post(
        "/api/upload",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty_res.status_code == 400

    corrupt_res = client.post(
        "/api/upload",
        files={"file": ("corrupt.pdf", b"%PDF-1.4\nnot-a-valid-pdf-body", "application/pdf")},
    )
    assert corrupt_res.status_code == 400
