import logging
from pathlib import Path
import threading
from typing import Dict, List, Tuple, Union

import easyocr
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps, ImageStat

from app.config import settings

logger = logging.getLogger(__name__)

MAX_OCR_DIMENSION = 1280
MIN_OCR_DIMENSION = 700


class OCRService:
    """
    EasyOCR-based text extraction with adaptive image preprocessing
    (EXIF rotation, smart resizing, grayscale, contrast enhancement, and sharpening)
    and confidence reporting.
    """

    def __init__(self, languages: List[str] | None = None):
        self.languages = languages or settings.ocr_languages_list or ["en"]
        self._reader: easyocr.Reader | None = None
        self._lock = threading.Lock()

    @property
    def reader(self) -> easyocr.Reader:
        if self._reader is None:
            with self._lock:
                if self._reader is None:
                    logger.info("Initializing EasyOCR reader with languages=%s", self.languages)
                    self._reader = easyocr.Reader(self.languages, gpu=False, verbose=False)
        return self._reader

    def warmup(self) -> None:
        """Initialize the EasyOCR reader once during backend startup."""
        _ = self.reader

    @staticmethod
    def preprocess_image(img: Image.Image) -> Image.Image:
        """
        Apply adaptive preprocessing based on image dimensions and contrast:
        - EXIF orientation correction
        - Upscale tiny images (<700px) or downscale oversized phone photos (>1600px)
        - Grayscale conversion & autocontrast when contrast is low
        - Mild sharpening for blurry/low-res packaging photos
        """
        # 1. Fix EXIF rotation from mobile cameras
        img = ImageOps.exif_transpose(img)

        # 2. Smart resize for speed & OCR legibility
        width, height = img.size
        longest = max(width, height)
        if longest > MAX_OCR_DIMENSION:
            img.thumbnail((MAX_OCR_DIMENSION, MAX_OCR_DIMENSION), Image.Resampling.LANCZOS)
        elif longest < MIN_OCR_DIMENSION and longest > 0:
            scale = MIN_OCR_DIMENSION / longest
            new_size = (int(width * scale), int(height * scale))
            img = img.resize(new_size, Image.Resampling.LANCZOS)

        # 3. Convert to grayscale to inspect contrast
        gray = img.convert("L")
        stat = ImageStat.Stat(gray)
        stddev = stat.stddev[0] if stat.stddev else 50.0

        # Apply autocontrast + mild contrast boost only when image contrast is low
        if stddev < 48.0:
            gray = ImageOps.autocontrast(gray, cutoff=1)
            gray = ImageEnhance.Contrast(gray).enhance(1.3)

        # Apply mild sharpening for small print / slightly blurry strips
        if longest < 1200 or stddev < 45.0:
            gray = gray.filter(ImageFilter.SHARPEN)

        return gray.convert("RGB")

    def extract_text_with_confidence(
        self,
        image_input: Union[str, Path, Image.Image, np.ndarray],
        page_number: int = 1,
    ) -> Tuple[str, float]:
        """
        Run EasyOCR on an image file, PIL Image, or ndarray.
        Returns (ordered_text, mean_confidence in [0.0, 1.0]).
        """
        try:
            if isinstance(image_input, (str, Path)):
                with Image.open(image_input) as img:
                    processed = self.preprocess_image(img)
                    img_array = np.array(processed)
            elif isinstance(image_input, Image.Image):
                processed = self.preprocess_image(image_input)
                img_array = np.array(processed)
            else:
                img_array = image_input

            results = self.reader.readtext(img_array, detail=1, paragraph=False)
            if not results:
                return "", 0.0

            # Sort detected text boxes top-to-bottom, then left-to-right
            ordered = sorted(results, key=lambda item: (item[0][0][1], item[0][0][0]))
            lines: List[str] = []
            confidences: List[float] = []
            for _, text, conf in ordered:
                cleaned = (text or "").strip()
                if cleaned:
                    lines.append(cleaned)
                    confidences.append(float(conf))

            mean_conf = round(sum(confidences) / len(confidences), 4) if confidences else 0.0
            return "\n".join(lines), mean_conf
        except Exception as exc:
            logger.exception("OCR processing failed on page %d: %s", page_number, exc)
            raise RuntimeError(f"OCR failed on page {page_number}: {exc}") from exc

    def extract_text_from_image(
        self,
        image_input: Union[str, Path, Image.Image, np.ndarray],
        page_number: int = 1,
    ) -> str:
        """Backward-compatible wrapper returning extracted text."""
        text, _ = self.extract_text_with_confidence(image_input, page_number=page_number)
        return text


ocr_service = OCRService()
