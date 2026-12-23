import logging
from pathlib import Path
from typing import List, Union

import easyocr
import numpy as np
from PIL import Image

from app.config import settings

logger = logging.getLogger(__name__)


class OCRService:
    """
    EasyOCR-based text extraction for JPG/JPEG/PNG images and scanned PDF pages.
    Supports English initially and is configurable for additional languages via OCR_LANGUAGES.
    """

    def __init__(self, languages: List[str] | None = None):
        self.languages = languages or settings.ocr_languages_list or ["en"]
        self._reader: easyocr.Reader | None = None

    @property
    def reader(self) -> easyocr.Reader:
        if self._reader is None:
            logger.info("Initializing EasyOCR reader with languages=%s", self.languages)
            self._reader = easyocr.Reader(self.languages, gpu=False, verbose=False)
        return self._reader

    def extract_text_from_image(
        self,
        image_input: Union[str, Path, Image.Image, np.ndarray],
        page_number: int = 1,
    ) -> str:
        """Run EasyOCR on an image file or PIL Image while preserving top-to-bottom reading order."""
        try:
            if isinstance(image_input, (str, Path)):
                with Image.open(image_input) as img:
                    img_array = np.array(img.convert("RGB"))
            elif isinstance(image_input, Image.Image):
                img_array = np.array(image_input.convert("RGB"))
            else:
                img_array = image_input

            results = self.reader.readtext(img_array, detail=1, paragraph=True)
            # Sort detected text boxes top-to-bottom, then left-to-right
            ordered = sorted(results, key=lambda item: (item[0][0][1], item[0][0][0]))
            lines = [text.strip() for _, text in ordered if text and text.strip()]
            return "\n".join(lines)
        except Exception as exc:
            logger.exception("OCR processing failed on page %d: %s", page_number, exc)
            raise RuntimeError(f"OCR failed on page {page_number}: {exc}") from exc


ocr_service = OCRService()
