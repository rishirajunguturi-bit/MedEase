import io
import logging
from pathlib import Path
import threading
from typing import List, Tuple, Union

from google import genai
from google.genai import types
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps, ImageStat

from app.config import settings

logger = logging.getLogger(__name__)

MAX_OCR_DIMENSION = 1280
MIN_OCR_DIMENSION = 700

OCR_PROMPT = (
    "Transcribe all visible text on this medicine leaflet or packaging image verbatim. "
    "Preserve exact medicine names, active ingredients, numbers, units (e.g. mg, ml), "
    "dosage instructions, warnings, and manufacturer details. "
    "Do not summarize, paraphrase, or invent any text. "
    "Return only the transcribed plain text, or an empty string if no text is readable."
)


class OCRService:
    """
    Lightweight Gemini Vision OCR with adaptive Pillow image preprocessing
    (EXIF rotation, smart resizing, grayscale, contrast enhancement, and sharpening).
    Eliminates local PyTorch/EasyOCR RAM overhead for low-memory deployments.
    """

    def __init__(self, languages: List[str] | None = None):
        self.languages = languages or settings.ocr_languages_list or ["en"]
        self._client: genai.Client | None = None
        self._configured_key: str | None = None
        self._lock = threading.Lock()

    def _get_client(self) -> genai.Client:
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key or api_key == "your_gemini_api_key":
            raise RuntimeError("GEMINI_API_KEY is not configured in backend/.env.")
        with self._lock:
            if self._client is None or self._configured_key != api_key:
                self._client = genai.Client(api_key=api_key)
                self._configured_key = api_key
        return self._client

    def warmup(self) -> None:
        """No-op: API-based OCR requires no local model weights in RAM."""
        return None

    @staticmethod
    def preprocess_image(img: Image.Image) -> Image.Image:
        """
        Apply adaptive preprocessing based on image dimensions and contrast:
        - EXIF orientation correction
        - Upscale tiny images (<700px) or downscale oversized phone photos (>1280px)
        - Grayscale conversion & autocontrast when contrast is low
        - Mild sharpening for blurry/low-res packaging photos
        """
        img = ImageOps.exif_transpose(img)

        width, height = img.size
        longest = max(width, height)
        if longest > MAX_OCR_DIMENSION:
            img.thumbnail((MAX_OCR_DIMENSION, MAX_OCR_DIMENSION), Image.Resampling.LANCZOS)
        elif longest < MIN_OCR_DIMENSION and longest > 0:
            scale = MIN_OCR_DIMENSION / longest
            new_size = (int(width * scale), int(height * scale))
            img = img.resize(new_size, Image.Resampling.LANCZOS)

        gray = img.convert("L")
        stat = ImageStat.Stat(gray)
        stddev = stat.stddev[0] if stat.stddev else 50.0

        if stddev < 48.0:
            gray = ImageOps.autocontrast(gray, cutoff=1)
            gray = ImageEnhance.Contrast(gray).enhance(1.3)

        if longest < 1200 or stddev < 45.0:
            gray = gray.filter(ImageFilter.SHARPEN)

        return gray.convert("RGB")

    @staticmethod
    def _to_jpeg_bytes(image_input: Union[str, Path, Image.Image, np.ndarray]) -> bytes:
        if isinstance(image_input, (str, Path)):
            with Image.open(image_input) as img:
                processed = OCRService.preprocess_image(img)
        elif isinstance(image_input, Image.Image):
            processed = OCRService.preprocess_image(image_input)
        else:
            img = Image.fromarray(image_input)
            processed = OCRService.preprocess_image(img)

        buf = io.BytesIO()
        processed.save(buf, format="JPEG", quality=88)
        return buf.getvalue()

    def extract_text_with_confidence(
        self,
        image_input: Union[str, Path, Image.Image, np.ndarray],
        page_number: int = 1,
    ) -> Tuple[str, float]:
        """
        Extract verbatim text from an image using Gemini Vision.
        Returns (text, confidence in [0.0, 1.0]).
        """
        try:
            jpeg_bytes = self._to_jpeg_bytes(image_input)
            client = self._get_client()
            response = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=[
                    types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"),
                    OCR_PROMPT,
                ],
                config=types.GenerateContentConfig(temperature=0.0),
            )
            extracted = (getattr(response, "text", None) or "").strip()
            conf = 0.92 if extracted else 0.0
            return extracted, conf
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
