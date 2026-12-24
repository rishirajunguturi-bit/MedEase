import hashlib
import logging
import threading
from typing import Dict, List, Union

import numpy as np
from sentence_transformers import SentenceTransformer

from app.config import settings

logger = logging.getLogger(__name__)

EXPECTED_EMBEDDING_DIM = 384


class EmbeddingService:
    """
    Generates L2-normalized 384-dimensional embeddings using
    sentence-transformers/all-MiniLM-L6-v2 on CPU.
    """

    def __init__(self, model_name: str | None = None):
        self.model_name = model_name or settings.EMBEDDING_MODEL
        self._model: SentenceTransformer | None = None
        self._hash_cache: Dict[str, np.ndarray] = {}
        self._lock = threading.Lock()

    def warmup(self) -> None:
        """Initialize the SentenceTransformer model once during backend startup."""
        _ = self.model

    @property
    def model(self) -> SentenceTransformer:
        """Lazy singleton initialization so the model is loaded only once."""
        if self._model is None:
            with self._lock:
                if self._model is None:
                    logger.info("Loading SentenceTransformer model on CPU: %s", self.model_name)
                    self._model = SentenceTransformer(self.model_name, device="cpu")
        return self._model

    @property
    def embedding_dimension(self) -> int:
        dim = self.model.get_sentence_embedding_dimension()
        return int(dim) if dim is not None else EXPECTED_EMBEDDING_DIM

    def generate_embeddings(
        self,
        chunks: List[Union[str, dict]],
        batch_size: int = 32,
    ) -> np.ndarray:
        """
        Accept a list of text strings or chunk dicts and return a normalized
        float32 NumPy array of shape (N, 384).
        """
        texts: List[str] = []
        for item in chunks:
            raw = item.get("text", "") if isinstance(item, dict) else str(item or "")
            cleaned = raw.strip()
            if cleaned:
                texts.append(cleaned)

        if not texts:
            return np.empty((0, EXPECTED_EMBEDDING_DIM), dtype=np.float32)

        content_key = hashlib.sha256("\n|||\n".join(texts).encode("utf-8")).hexdigest()
        if content_key in self._hash_cache:
            return self._hash_cache[content_key]

        vectors = self.model.encode(
            texts,
            batch_size=batch_size,
            convert_to_numpy=True,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        arr = np.asarray(vectors, dtype=np.float32)

        if arr.ndim != 2 or arr.shape[1] != EXPECTED_EMBEDDING_DIM:
            raise RuntimeError(
                f"Unexpected embedding shape {arr.shape}; expected (*, {EXPECTED_EMBEDDING_DIM})."
            )
        if len(self._hash_cache) < 64:
            self._hash_cache[content_key] = arr
        return arr


embedding_service = EmbeddingService()
