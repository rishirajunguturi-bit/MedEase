import json
import logging
from pathlib import Path
from typing import List, Tuple

import faiss
import numpy as np

from app.config import settings
from app.models.document import DocumentChunk
from app.services.embedding_service import embedding_service

logger = logging.getLogger(__name__)


class DocumentVectorStore:
    """
    Document-isolated FAISS vector store.
    Each document_id has its own directory containing:
      - index.faiss (IndexFlatIP over L2-normalized vectors)
      - chunks.json (ordered list of DocumentChunk dicts aligned 1:1 with FAISS IDs)
    """

    def __init__(self, base_dir: Path | None = None):
        self.base_dir = base_dir or settings.VECTORSTORE_DIR
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _doc_dir(self, document_id: str) -> Path:
        safe_id = "".join(c for c in document_id if c.isalnum() or c in ("-", "_"))
        return self.base_dir / safe_id

    def exists(self, document_id: str) -> bool:
        doc_dir = self._doc_dir(document_id)
        return (doc_dir / "index.faiss").exists() and (doc_dir / "chunks.json").exists()

    def build_and_save(self, document_id: str, chunks: List[DocumentChunk]) -> int:
        """Generate embeddings for chunks and persist synchronized FAISS index + metadata."""
        if not chunks:
            raise ValueError("Cannot build vector store from empty chunk list.")

        texts = [chunk.original_text for chunk in chunks]
        embeddings = embedding_service.embed_texts(texts)
        dimension = embeddings.shape[1]

        index = faiss.IndexFlatIP(dimension)
        index.add(embeddings)

        doc_dir = self._doc_dir(document_id)
        doc_dir.mkdir(parents=True, exist_ok=True)

        faiss.write_index(index, str(doc_dir / "index.faiss"))
        with open(doc_dir / "chunks.json", "w", encoding="utf-8") as f:
            json.dump([chunk.model_dump() for chunk in chunks], f, ensure_ascii=False, indent=2)

        logger.info("Saved FAISS index (%d vectors) for document %s", len(chunks), document_id)
        return len(chunks)

    def search(
        self,
        document_id: str,
        query: str,
        top_k: int = 5,
        min_score: float = 0.15,
    ) -> List[Tuple[DocumentChunk, float]]:
        """
        Search ONLY the specified document's FAISS index.
        Returns [(DocumentChunk, similarity_score), ...] sorted by descending score.
        """
        doc_dir = self._doc_dir(document_id)
        index_path = doc_dir / "index.faiss"
        chunks_path = doc_dir / "chunks.json"

        if not index_path.exists() or not chunks_path.exists():
            raise FileNotFoundError(f"Vector index not found for document_id={document_id}")

        index = faiss.read_index(str(index_path))
        with open(chunks_path, "r", encoding="utf-8") as f:
            raw_chunks = json.load(f)

        if index.ntotal != len(raw_chunks):
            raise RuntimeError(
                f"FAISS index ({index.ntotal}) and metadata ({len(raw_chunks)}) are out of sync for {document_id}."
            )

        query_vec = embedding_service.embed_query(query)
        k = min(top_k, index.ntotal)
        scores, indices = index.search(query_vec, k)

        results: List[Tuple[DocumentChunk, float]] = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(raw_chunks):
                continue
            if float(score) < min_score:
                continue
            chunk = DocumentChunk(**raw_chunks[idx])
            # Extra isolation guard
            if chunk.document_id != document_id:
                continue
            results.append((chunk, float(score)))

        return results


vector_store = DocumentVectorStore()
