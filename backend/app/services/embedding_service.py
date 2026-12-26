import hashlib
import logging
import threading
from typing import Dict, List, Union

from google import genai
from google.genai import types
import numpy as np

from app.config import settings

logger = logging.getLogger(__name__)

EXPECTED_EMBEDDING_DIM = 384
DEFAULT_GEMINI_EMBEDDING_MODEL = "gemini-embedding-001"


class EmbeddingService:
    """
    Generates L2-normalized 384-dimensional embeddings via Google Gemini Embeddings API
    (`gemini-embedding-001`), with a lightweight deterministic NumPy fallback for offline tests.
    Eliminates local PyTorch/SentenceTransformer RAM overhead for low-memory deployments.
    """

    def __init__(self, model_name: str | None = None):
        configured = model_name or settings.EMBEDDING_MODEL
        if "minilm" in configured.lower() or "sentence-transformers" in configured.lower():
            configured = DEFAULT_GEMINI_EMBEDDING_MODEL
        self.model_name = configured
        self._client: genai.Client | None = None
        self._configured_key: str | None = None
        self._hash_cache: Dict[str, np.ndarray] = {}
        self._lock = threading.Lock()

    def warmup(self) -> None:
        """No-op: API-based embeddings require no local model weights in RAM."""
        return None

    def _get_client(self) -> genai.Client | None:
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key or api_key == "your_gemini_api_key":
            return None
        with self._lock:
            if self._client is None or self._configured_key != api_key:
                self._client = genai.Client(api_key=api_key)
                self._configured_key = api_key
        return self._client

    @property
    def embedding_dimension(self) -> int:
        return EXPECTED_EMBEDDING_DIM

    @staticmethod
    def _normalize_rows(arr: np.ndarray) -> np.ndarray:
        norms = np.linalg.norm(arr, axis=1, keepdims=True)
        norms = np.where(norms == 0, 1.0, norms)
        return (arr / norms).astype(np.float32)

    @staticmethod
    def _local_hash_embeddings(texts: List[str]) -> np.ndarray:
        """Zero-dependency deterministic 384-dim trigram/word hashing fallback."""
        mat = np.zeros((len(texts), EXPECTED_EMBEDDING_DIM), dtype=np.float32)
        for row_idx, text in enumerate(texts):
            lowered = f" {text.lower()} "
            tokens = lowered.split()
            for tok in tokens:
                idx = int(hashlib.md5(tok.encode("utf-8")).hexdigest(), 16) % EXPECTED_EMBEDDING_DIM
                mat[row_idx, idx] += 2.0
            for i in range(max(0, len(lowered) - 2)):
                tri = lowered[i : i + 3]
                idx = int(hashlib.md5(tri.encode("utf-8")).hexdigest(), 16) % EXPECTED_EMBEDDING_DIM
                mat[row_idx, idx] += 1.0
        return EmbeddingService._normalize_rows(mat)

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

        client = self._get_client()
        arr: np.ndarray | None = None

        if client is not None:
            try:
                all_vectors: List[List[float]] = []
                for start in range(0, len(texts), batch_size):
                    batch = texts[start : start + batch_size]
                    resp = client.models.embed_content(
                        model=self.model_name,
                        contents=batch,
                        config=types.EmbedContentConfig(
                            output_dimensionality=EXPECTED_EMBEDDING_DIM
                        ),
                    )
                    for emb in resp.embeddings:
                        all_vectors.append(list(emb.values))
                arr = self._normalize_rows(np.asarray(all_vectors, dtype=np.float32))
            except Exception as exc:
                logger.warning("Gemini embedding API failed, using lightweight local fallback: %s", exc)
                arr = None

        if arr is None:
            arr = self._local_hash_embeddings(texts)

        if arr.ndim != 2 or arr.shape[1] != EXPECTED_EMBEDDING_DIM:
            raise RuntimeError(
                f"Unexpected embedding shape {arr.shape}; expected (*, {EXPECTED_EMBEDDING_DIM})."
            )

        if len(self._hash_cache) < 64:
            self._hash_cache[content_key] = arr
        return arr


embedding_service = EmbeddingService()
