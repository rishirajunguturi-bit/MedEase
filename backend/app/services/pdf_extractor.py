import logging
from pathlib import Path
from typing import Dict, List

import fitz  # PyMuPDF
from PIL import Image

logger = logging.getLogger(__name__)

# Minimum non-whitespace characters required before a PDF page is treated as scanned
MIN_SELECTABLE_TEXT_CHARS = 35


class PDFExtractor:
    """Extracts text page-by-page from PDFs using PyMuPDF and marks scanned pages for OCR."""

    def extract_pages(self, pdf_path: Path) -> List[Dict]:
        """
        Open a PDF and return per-page extraction metadata:
        [{'page': int, 'text': str, 'needs_ocr': bool, 'image': PIL.Image | None}]
        """
        pages: List[Dict] = []
        with fitz.open(pdf_path) as doc:
            for page_index, page in enumerate(doc, start=1):
                raw_text = page.get_text("text").strip()
                if len(raw_text) >= MIN_SELECTABLE_TEXT_CHARS:
                    pages.append(
                        {
                            "page": page_index,
                            "text": raw_text,
                            "needs_ocr": False,
                            "image": None,
                        }
                    )
                else:
                    logger.info(
                        "Page %d of %s has insufficient selectable text (%d chars); marking for OCR.",
                        page_index,
                        pdf_path.name,
                        len(raw_text),
                    )
                    # Render at 2x resolution for accurate EasyOCR recognition
                    pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
                    pil_image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                    pages.append(
                        {
                            "page": page_index,
                            "text": raw_text,
                            "needs_ocr": True,
                            "image": pil_image,
                        }
                    )
        return pages


pdf_extractor = PDFExtractor()
