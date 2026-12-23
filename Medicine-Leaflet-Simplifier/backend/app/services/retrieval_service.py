import json
import logging
from pathlib import Path
from typing import Dict, List

from app.config import settings
from app.services.embedding_service import embedding_service
from app.services.vectorstore_service import vectorstore_service

logger = logging.getLogger(__name__)


class RetrievalService:
    """
    Performs document-isolated semantic search using the Phase 3.1 embedding model
    and Phase 3.2 FAISS IndexFlatIP index.
    """

    def __init__(self, processed_dir: Path | None = None):
        self.processed_dir = processed_dir or settings.PROCESSED_DIR

    def _load_chunks(self, document_id: str) -> List[Dict]:
        safe_id = "".join(c for c in document_id if c.isalnum() or c in ("-", "_"))
        chunks_path = self.processed_dir / safe_id / "chunks.json"
        if not chunks_path.exists():
            raise FileNotFoundError(f"Processed chunks not found for document '{document_id}'.")
        with open(chunks_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def _ensure_index_ready(self, document_id: str) -> None:
        """
        If a document was uploaded in an earlier phase before FAISS indexing was added,
        automatically build its chunks/embeddings/FAISS index from backend/uploads/.
        """
        if vectorstore_service.index_exists(document_id):
            return

        safe_id = "".join(c for c in document_id if c.isalnum() or c in ("-", "_"))
        proc_dir = self.processed_dir / safe_id
        if (proc_dir / "embeddings.npy").exists() and (proc_dir / "chunks.json").exists():
            filename = document_id
            meta_path = proc_dir / "metadata.json"
            if meta_path.exists():
                with open(meta_path, "r", encoding="utf-8") as f:
                    filename = json.load(f).get("filename", document_id)
            vectorstore_service.build_index_for_document(
                document_id=document_id,
                filename=filename,
                embedding_model=embedding_service.model_name,
            )
            return

        matches = list(settings.UPLOAD_DIR.glob(f"{safe_id}_*"))
        if matches:
            from app.services.document_service import document_service

            file_path = matches[0]
            original_name = file_path.name[len(safe_id) + 1 :]
            logger.info("Auto-indexing legacy upload %s (%s) into FAISS.", document_id, original_name)
            document_service.process_document(
                file_path=file_path,
                file_ext=file_path.suffix,
                document_id=document_id,
                original_filename=original_name,
            )

    def search(
        self,
        document_id: str,
        question: str,
        top_k: int | None = None,
        min_similarity: float | None = None,
    ) -> Dict:
        """
        Embed the user's question and search ONLY the specified document's FAISS index.
        Returns original, unmodified leaflet chunks with page numbers and similarity scores.
        """
        cleaned_doc_id = (document_id or "").strip()
        cleaned_question = (question or "").strip()
        if not cleaned_doc_id:
            raise ValueError("document_id is required.")
        if not cleaned_question:
            raise ValueError("question cannot be empty.")

        k = top_k if top_k is not None else settings.DEFAULT_TOP_K
        if k < 1 or k > 20:
            raise ValueError("top_k must be between 1 and 20.")

        threshold = (
            min_similarity if min_similarity is not None else settings.DEFAULT_MIN_SIMILARITY
        )

        # Ensure index exists (auto-index legacy Phase 2 uploads if present in backend/uploads)
        self._ensure_index_ready(cleaned_doc_id)

        # Load document-specific FAISS index and original chunk metadata
        index, _ = vectorstore_service.load_document_index(cleaned_doc_id)
        chunks = self._load_chunks(cleaned_doc_id)

        if index.ntotal != len(chunks):
            raise RuntimeError(
                f"FAISS index ({index.ntotal}) and chunks.json ({len(chunks)}) are out of sync."
            )

        # Reuse Phase 3.1 SentenceTransformer singleton to embed the question
        query_vector = embedding_service.generate_embeddings([cleaned_question])
        actual_k = min(k, index.ntotal)
        scores, indices = index.search(query_vector, actual_k)

        results: List[Dict] = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(chunks):
                continue
            sim_score = float(score)
            if sim_score < threshold:
                continue

            chunk = chunks[idx]
            # Strict document isolation check
            if chunk.get("document_id") != cleaned_doc_id:
                continue

            results.append(
                {
                    "chunk_id": chunk["chunk_id"],
                    "text": chunk["text"],
                    "page_number": chunk["page_number"],
                    "similarity_score": round(sim_score, 4),
                    "extraction_method": chunk["extraction_method"],
                }
            )

        return {
            "document_id": cleaned_doc_id,
            "question": cleaned_question,
            "results": results,
            "total_results": len(results),
            "search_status": "success" if results else "no_results",
        }


retrieval_service = RetrievalService()
