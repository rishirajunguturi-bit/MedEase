import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Tuple

import faiss
import numpy as np

from app.config import settings

logger = logging.getLogger(__name__)


class VectorStoreService:
    """
    Manages document-specific FAISS IndexFlatIP indexes under:
      vectorstore/documents/[document_id]/
        - faiss.index
        - index_metadata.json
    """

    def __init__(
        self,
        vectorstore_dir: Path | None = None,
        processed_dir: Path | None = None,
    ):
        self.vectorstore_dir = vectorstore_dir or settings.VECTORSTORE_DIR
        self.processed_dir = processed_dir or settings.PROCESSED_DIR
        self.vectorstore_dir.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def _sanitize_doc_id(document_id: str) -> str:
        safe_id = "".join(c for c in document_id if c.isalnum() or c in ("-", "_"))
        if not safe_id:
            raise ValueError("Invalid document_id.")
        return safe_id

    def _index_dir(self, document_id: str) -> Path:
        return self.vectorstore_dir / self._sanitize_doc_id(document_id)

    def _processed_doc_dir(self, document_id: str) -> Path:
        return self.processed_dir / self._sanitize_doc_id(document_id)

    def index_exists(self, document_id: str) -> bool:
        idx_dir = self._index_dir(document_id)
        return (idx_dir / "faiss.index").exists() and (idx_dir / "index_metadata.json").exists()

    def build_index_for_document(
        self,
        document_id: str,
        filename: str,
        embedding_model: str,
        force_rebuild: bool = False,
    ) -> Dict:
        """
        Load Phase 3.1 embeddings.npy for document_id, create a FAISS IndexFlatIP,
        and persist faiss.index + index_metadata.json.
        Skips rebuilding if a valid index already exists unless force_rebuild=True.
        """
        idx_dir = self._index_dir(document_id)
        index_path = idx_dir / "faiss.index"
        meta_path = idx_dir / "index_metadata.json"

        if not force_rebuild and index_path.exists() and meta_path.exists():
            try:
                existing_index = faiss.read_index(str(index_path))
                with open(meta_path, "r", encoding="utf-8") as f:
                    existing_meta = json.load(f)
                if existing_index.ntotal == existing_meta.get("total_indexed_chunks"):
                    logger.info("Reusing existing FAISS index for document %s", document_id)
                    return existing_meta
            except Exception:
                logger.warning("Existing FAISS index for %s invalid; rebuilding.", document_id)

        proc_dir = self._processed_doc_dir(document_id)
        embeddings_path = proc_dir / "embeddings.npy"
        if not embeddings_path.exists():
            raise FileNotFoundError(f"Processed embeddings not found for document '{document_id}'.")

        embeddings = np.load(embeddings_path)
        embeddings = np.asarray(embeddings, dtype=np.float32)
        if embeddings.ndim != 2 or embeddings.shape[0] == 0:
            raise ValueError(f"Invalid or empty embeddings array for document '{document_id}'.")

        num_vectors, dimension = embeddings.shape
        index = faiss.IndexFlatIP(dimension)
        index.add(embeddings)

        idx_dir.mkdir(parents=True, exist_ok=True)
        faiss.write_index(index, str(index_path))

        short_model_name = embedding_model.split("/")[-1]
        index_metadata = {
            "document_id": document_id,
            "filename": filename,
            "total_indexed_chunks": int(num_vectors),
            "embedding_model": short_model_name,
            "embedding_dimension": int(dimension),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "faiss_index_type": "IndexFlatIP",
        }
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump(index_metadata, f, ensure_ascii=False, indent=2)

        logger.info("Built FAISS IndexFlatIP (%d vectors, dim=%d) for %s", num_vectors, dimension, document_id)
        return index_metadata

    def load_document_index(self, document_id: str) -> Tuple[faiss.Index, Dict]:
        """Load only the requested document's FAISS index and metadata into memory."""
        idx_dir = self._index_dir(document_id)
        index_path = idx_dir / "faiss.index"
        meta_path = idx_dir / "index_metadata.json"

        if not index_path.exists() or not meta_path.exists():
            raise FileNotFoundError(f"FAISS index not found for document '{document_id}'.")

        try:
            index = faiss.read_index(str(index_path))
            with open(meta_path, "r", encoding="utf-8") as f:
                metadata = json.load(f)
        except Exception as exc:
            raise RuntimeError(f"Corrupted FAISS index for document '{document_id}': {exc}") from exc

        if index.ntotal != metadata.get("total_indexed_chunks"):
            raise RuntimeError(
                f"FAISS index count ({index.ntotal}) does not match metadata "
                f"({metadata.get('total_indexed_chunks')}) for document '{document_id}'."
            )

        return index, metadata


vectorstore_service = VectorStoreService()
