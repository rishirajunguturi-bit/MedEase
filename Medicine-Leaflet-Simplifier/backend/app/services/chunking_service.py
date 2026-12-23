from typing import Dict, List

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.config import settings


class ChunkingService:
    """
    Splits page-level extracted medicine leaflet text into overlapping chunks
    while strictly preserving original text, page boundaries, and extraction metadata.
    """

    def __init__(
        self,
        chunk_size: int | None = None,
        chunk_overlap: int | None = None,
    ):
        self.chunk_size = chunk_size if chunk_size is not None else settings.DEFAULT_CHUNK_SIZE
        self.chunk_overlap = (
            chunk_overlap if chunk_overlap is not None else settings.DEFAULT_CHUNK_OVERLAP
        )
        if self.chunk_overlap >= self.chunk_size:
            raise ValueError("chunk_overlap must be smaller than chunk_size.")

        self._splitter = RecursiveCharacterTextSplitter(
            chunk_size=self.chunk_size,
            chunk_overlap=self.chunk_overlap,
            # Prefer paragraph, line, and sentence boundaries before falling back to spaces
            separators=["\n\n", "\n", ". ", "? ", "! ", "; ", " ", ""],
            keep_separator=True,
        )

    def chunk_pages(
        self,
        document_id: str,
        extracted_pages: List[Dict],
        chunk_size: int | None = None,
        chunk_overlap: int | None = None,
    ) -> List[Dict]:
        """
        Chunk extracted pages individually (never combining across pages).
        Returns list of:
        {
            "chunk_id": "chunk_001",
            "document_id": "...",
            "page_number": 1,
            "extraction_method": "PDF_TEXT" | "OCR",
            "text": "Original extracted leaflet text..."
        }
        """
        splitter = self._splitter
        if chunk_size is not None or chunk_overlap is not None:
            size = chunk_size if chunk_size is not None else self.chunk_size
            overlap = chunk_overlap if chunk_overlap is not None else self.chunk_overlap
            if overlap >= size:
                raise ValueError("chunk_overlap must be smaller than chunk_size.")
            splitter = RecursiveCharacterTextSplitter(
                chunk_size=size,
                chunk_overlap=overlap,
                separators=["\n\n", "\n", ". ", "? ", "! ", "; ", " ", ""],
                keep_separator=True,
            )

        chunks: List[Dict] = []
        counter = 1

        for page_item in extracted_pages:
            page_num = int(page_item.get("page", 1))
            method = page_item.get("method", "PDF_TEXT")
            page_text = (page_item.get("text") or "").strip()

            if not page_text:
                continue

            pieces = splitter.split_text(page_text)
            for piece in pieces:
                cleaned_piece = piece.strip()
                if not cleaned_piece:
                    continue
                chunks.append(
                    {
                        "chunk_id": f"chunk_{counter:03d}",
                        "document_id": document_id,
                        "page_number": page_num,
                        "extraction_method": method,
                        "text": cleaned_piece,
                    }
                )
                counter += 1

        return chunks


chunking_service = ChunkingService()
