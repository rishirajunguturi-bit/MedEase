import json
import shutil
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np

from app.config import settings


class MetadataManager:
    """
    Persists per-document chunks, NumPy embeddings, and metadata under:
      processed/documents/[document_id]/
        - chunks.json
        - embeddings.npy
        - metadata.json
    """

    def __init__(self, base_dir: Path | None = None):
        self.base_dir = base_dir or settings.PROCESSED_DIR
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _doc_dir(self, document_id: str) -> Path:
        safe_id = "".join(c for c in document_id if c.isalnum() or c in ("-", "_"))
        if not safe_id:
            raise ValueError("Invalid document_id for processed storage.")
        return self.base_dir / safe_id

    def save_processed_document(
        self,
        document_id: str,
        filename: str,
        total_pages: int,
        chunks: List[Dict],
        embeddings: np.ndarray,
        embedding_model: str,
        embedding_dimension: int,
        medicine_identification: Optional[Dict] = None,
    ) -> Dict:
        """
        Save chunks.json, embeddings.npy, and metadata.json in an isolated
        document directory. Replaces any previous processed data cleanly.
        """
        if len(chunks) != len(embeddings):
            raise ValueError(
                f"Chunk count ({len(chunks)}) does not match embedding count ({len(embeddings)})."
            )

        doc_dir = self._doc_dir(document_id)
        if doc_dir.exists():
            shutil.rmtree(doc_dir)
        doc_dir.mkdir(parents=True, exist_ok=True)

        # 1. Save chunks.json
        chunks_path = doc_dir / "chunks.json"
        with open(chunks_path, "w", encoding="utf-8") as f:
            json.dump(chunks, f, ensure_ascii=False, indent=2)

        # 2. Save embeddings.npy
        embeddings_path = doc_dir / "embeddings.npy"
        np.save(embeddings_path, embeddings)

        # 3. Save metadata.json
        short_model_name = embedding_model.split("/")[-1]
        metadata = {
            "document_id": document_id,
            "filename": filename,
            "total_pages": total_pages,
            "total_chunks": len(chunks),
            "embedding_model": short_model_name,
            "embedding_dimension": embedding_dimension,
            "medicine_identification": medicine_identification,
            "chunks": [
                {
                    "chunk_id": c["chunk_id"],
                    "page_number": c["page_number"],
                    "section_name": c.get("section_name", "General Information"),
                    "source_type": c.get("source_type", c["extraction_method"]),
                    "extraction_method": c["extraction_method"],
                    "original_text": c.get("original_text", c["text"]),
                    "text": c["text"],
                }
                for c in chunks
            ],
        }
        metadata_path = doc_dir / "metadata.json"
        with open(metadata_path, "w", encoding="utf-8") as f:
            json.dump(metadata, f, ensure_ascii=False, indent=2)

        return metadata

    def load_metadata(self, document_id: str) -> Optional[Dict]:
        doc_dir = self._doc_dir(document_id)
        meta_path = doc_dir / "metadata.json"
        if not meta_path.exists():
            return None
        with open(meta_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def update_medicine_identification(self, document_id: str, identification: Dict) -> Optional[Dict]:
        doc_dir = self._doc_dir(document_id)
        meta_path = doc_dir / "metadata.json"
        if not meta_path.exists():
            return None
        with open(meta_path, "r", encoding="utf-8") as f:
            metadata = json.load(f)
        metadata["medicine_identification"] = identification
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump(metadata, f, ensure_ascii=False, indent=2)
        return metadata


metadata_manager = MetadataManager()
