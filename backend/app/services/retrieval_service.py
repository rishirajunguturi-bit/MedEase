import json
import logging
import re
from pathlib import Path
from typing import Dict, List, Set, Tuple

from app.config import settings
from app.services.embedding_service import embedding_service
from app.services.vectorstore_service import vectorstore_service

logger = logging.getLogger(__name__)

STOPWORDS: Set[str] = {
    "what", "is", "are", "the", "this", "that", "for", "with", "and", "or",
    "to", "of", "in", "on", "can", "i", "should", "how", "do", "does", "any",
    "about", "it", "my", "me", "there", "be", "if", "when", "take", "taking",
}

SYNONYM_MAP: Dict[str, List[str]] = {
    "precaution": ["warning", "warnings", "precautions", "avoid", "caution"],
    "precautions": ["warning", "warnings", "precaution", "avoid", "caution"],
    "warning": ["warnings", "precautions", "contraindications", "danger"],
    "warnings": ["warning", "precautions", "contraindications", "danger"],
    "use": ["uses", "used", "indication", "indications", "treat", "relief"],
    "uses": ["use", "used", "indication", "indications", "treat", "relief"],
    "side": ["adverse", "reaction", "reactions", "effects"],
    "effects": ["adverse", "reaction", "reactions", "side"],
    "interaction": ["interactions", "interact", "other", "medicines", "drugs"],
    "interactions": ["interaction", "interact", "other", "medicines", "drugs"],
    "store": ["storage", "stored", "keep", "temperature", "moisture"],
    "storage": ["store", "stored", "keep", "temperature", "moisture"],
    "dosage": ["dose", "tablets", "capsules", "hours", "daily", "directions"],
    "dose": ["dosage", "tablets", "capsules", "hours", "daily", "directions"],
    "pregnant": ["pregnancy", "breastfeeding", "nursing"],
    "pregnancy": ["pregnant", "breastfeeding", "nursing"],
}


class RetrievalService:
    """
    Document-isolated Hybrid Retrieval Service combining:
    - FAISS cosine similarity (semantic search)
    - Lightweight keyword + section-name overlap with synonym expansion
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

    @staticmethod
    def _preprocess_query_tokens(question: str) -> Tuple[List[str], Set[str]]:
        tokens = [
            t for t in re.findall(r"[a-z0-9]+", question.lower())
            if len(t) > 1 and t not in STOPWORDS
        ]
        expanded: Set[str] = set(tokens)
        for tok in tokens:
            for syn in SYNONYM_MAP.get(tok, []):
                expanded.add(syn)
        return tokens, expanded

    @staticmethod
    def _keyword_overlap_score(
        query_tokens: List[str],
        expanded_tokens: Set[str],
        chunk: Dict,
    ) -> float:
        if not expanded_tokens:
            return 0.0
        haystack = f"{chunk.get('section_name', '')} {chunk.get('text', '')}".lower()
        doc_tokens = set(re.findall(r"[a-z0-9]+", haystack))
        if not doc_tokens:
            return 0.0

        exact_hits = sum(1 for t in query_tokens if t in doc_tokens)
        expanded_hits = sum(1 for t in expanded_tokens if t in doc_tokens)
        denom = max(len(query_tokens), 1)
        exact_ratio = min(exact_hits / denom, 1.0)
        expanded_ratio = min(expanded_hits / max(len(expanded_tokens), 1), 1.0)
        return 0.65 * exact_ratio + 0.35 * expanded_ratio

    def search(
        self,
        document_id: str,
        question: str,
        top_k: int | None = None,
        min_similarity: float | None = None,
    ) -> Dict:
        """
        Perform document-isolated hybrid (FAISS semantic + keyword) retrieval.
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

        self._ensure_index_ready(cleaned_doc_id)
        index, _ = vectorstore_service.load_document_index(cleaned_doc_id)
        chunks = self._load_chunks(cleaned_doc_id)

        if index.ntotal != len(chunks):
            raise RuntimeError(
                f"FAISS index ({index.ntotal}) and chunks.json ({len(chunks)}) are out of sync."
            )

        query_tokens, expanded_tokens = self._preprocess_query_tokens(cleaned_question)
        query_vector = embedding_service.generate_embeddings([cleaned_question])

        # Retrieve a broader candidate pool from FAISS, then re-rank with hybrid score
        pool_k = min(max(k * 2, 10), index.ntotal)
        scores, indices = index.search(query_vector, pool_k)

        candidates: List[Dict] = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(chunks):
                continue
            semantic_score = float(score)
            chunk = chunks[idx]
            if chunk.get("document_id") != cleaned_doc_id:
                continue

            kw_score = self._keyword_overlap_score(query_tokens, expanded_tokens, chunk)
            hybrid_score = 0.75 * semantic_score + 0.25 * kw_score

            # Keep if either semantic similarity or hybrid score clears threshold
            if max(semantic_score, hybrid_score) < threshold:
                continue

            candidates.append(
                {
                    "chunk_id": chunk["chunk_id"],
                    "text": chunk.get("original_text", chunk["text"]),
                    "page_number": chunk["page_number"],
                    "section_name": chunk.get("section_name", "General Information"),
                    "source_type": chunk.get("source_type", chunk["extraction_method"]),
                    "similarity_score": round(semantic_score, 4),
                    "relevance_score": round(hybrid_score, 4),
                    "extraction_method": chunk["extraction_method"],
                }
            )

        candidates.sort(key=lambda c: c["relevance_score"], reverse=True)
        results = candidates[:k]

        return {
            "document_id": cleaned_doc_id,
            "question": cleaned_question,
            "results": results,
            "total_results": len(results),
            "search_status": "success" if results else "no_results",
        }


retrieval_service = RetrievalService()
