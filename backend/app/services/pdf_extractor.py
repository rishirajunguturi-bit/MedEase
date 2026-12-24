import logging
from pathlib import Path
from typing import Dict, List

import fitz  # PyMuPDF
from PIL import Image

logger = logging.getLogger(__name__)

# Minimum non-whitespace characters required before a PDF page is treated as scanned
MIN_SELECTABLE_TEXT_CHARS = 35


class PDFExtractor:
    """
    Extracts structured text (paragraphs, headings, bullets, tables) page-by-page
    from PDFs using PyMuPDF, and renders scanned pages for EasyOCR.
    """

    @staticmethod
    def _extract_tables_text(page: fitz.Page) -> str:
        """Extract any tables on a PDF page into readable pipe-delimited rows."""
        try:
            tables = page.find_tables()
            if not tables or not tables.tables:
                return ""
            table_blocks: List[str] = []
            for table in tables.tables:
                rows = table.extract()
                formatted_rows = [
                    " | ".join((cell or "").strip().replace("\n", " ") for cell in row)
                    for row in rows
                    if any(cell and str(cell).strip() for cell in row)
                ]
                if formatted_rows:
                    table_blocks.append("\n".join(formatted_rows))
            return "\n\n".join(table_blocks)
        except Exception:
            return ""

    def extract_pages(self, pdf_path: Path) -> List[Dict]:
        """
        Open a PDF and return per-page extraction metadata:
        [{'page': int, 'text': str, 'needs_ocr': bool, 'image': PIL.Image | None}]
        """
        pages: List[Dict] = []
        with fitz.open(pdf_path) as doc:
            for page_index, page in enumerate(doc, start=1):
                blocks = page.get_text("blocks")
                # Sort text blocks top-to-bottom, left-to-right and preserve structure
                text_blocks = [
                    b[4].strip()
                    for b in sorted(blocks, key=lambda b: (round(b[1], 1), round(b[0], 1)))
                    if len(b) >= 5 and b[6] == 0 and b[4].strip()
                ]
                structured_text = "\n\n".join(text_blocks).strip()
                if not structured_text:
                    structured_text = page.get_text("text").strip()

                table_text = self._extract_tables_text(page)
                if table_text and table_text not in structured_text:
                    structured_text = f"{structured_text}\n\n{table_text}".strip()

                if len(structured_text) >= MIN_SELECTABLE_TEXT_CHARS:
                    pages.append(
                        {
                            "page": page_index,
                            "text": structured_text,
                            "needs_ocr": False,
                            "image": None,
                        }
                    )
                else:
                    logger.info(
                        "Page %d of %s has insufficient selectable text (%d chars); routing to OCR.",
                        page_index,
                        pdf_path.name,
                        len(structured_text),
                    )
                    pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
                    pil_image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                    pages.append(
                        {
                            "page": page_index,
                            "text": structured_text,
                            "needs_ocr": True,
                            "image": pil_image,
                        }
                    )
        return pages


pdf_extractor = PDFExtractor()
