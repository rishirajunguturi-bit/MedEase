import re
from typing import Dict, List, Tuple

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.config import settings

SECTION_PATTERNS = [
    r"what\s+.*?\s+(?:is|are)\s+and\s+what\s+(?:it\s+is|they\s+are)\s+used\s+for",
    r"what\s+.*?\s+(?:is|are)\s+used\s+for",
    r"uses?(?:\s+and\s+indications?)?",
    r"indications?",
    r"warnings?\s+and\s+(?:special\s+)?precautions?",
    r"important\s+warnings?",
    r"precautions?",
    r"contraindications?",
    r"do\s+not\s+(?:take|use)",
    r"how\s+to\s+(?:take|use)",
    r"dosage(?:\s+(?:and\s+administration|instructions?))?",
    r"possible\s+side\s+effects?",
    r"adverse\s+reactions?",
    r"side\s+effects?",
    r"(?:drug\s+)?interactions?",
    r"other\s+medicines?\s+and",
    r"pregnancy\s+and\s+breast-?feeding",
    r"how\s+to\s+store(?:\s+this\s+medicine)?",
    r"storage(?:\s+information)?",
    r"composition",
    r"manufacturer",
    r"overdose",
]

SECTION_REGEX = re.compile(
    r"^(?:\d+[\.\)]\s*)?(" + "|".join(SECTION_PATTERNS) + r")\b[:\-]?",
    re.IGNORECASE,
)


class ChunkingService:
    """
    Section-aware text chunker for medicine leaflets.
    Splits by: Headings/Sections -> Paragraphs -> Sentences -> Character limits,
    keeping headings together with their explanations and preserving full metadata.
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
            separators=["\n\n", "\n", ". ", "? ", "! ", "; ", " ", ""],
            keep_separator=True,
        )

    @staticmethod
    def _split_page_by_sections(page_text: str, initial_section: str) -> List[Tuple[str, str]]:
        """Group paragraphs under detected section headings while keeping each heading attached."""
        segments: List[Tuple[str, str]] = []
        current_section = initial_section
        buffer: List[str] = []

        for raw_line in page_text.splitlines():
            line = raw_line.strip()
            if not line:
                if buffer and buffer[-1] != "":
                    buffer.append("")
                continue

            is_heading = False
            if SECTION_REGEX.match(line):
                is_heading = True
            elif 4 <= len(line) <= 65 and line.isupper() and any(c.isalpha() for c in line):
                is_heading = True

            if is_heading:
                if buffer:
                    block = "\n".join(buffer).strip()
                    if block:
                        segments.append((current_section, block))
                    buffer = []
                current_section = line.rstrip(":- ")
                # Keep the heading itself inside the chunk text so context is never lost
                buffer.append(line)
            else:
                buffer.append(line)

        if buffer:
            block = "\n".join(buffer).strip()
            if block:
                segments.append((current_section, block))

        return segments

    def chunk_pages(
        self,
        document_id: str,
        extracted_pages: List[Dict],
        chunk_size: int | None = None,
        chunk_overlap: int | None = None,
    ) -> List[Dict]:
        """
        Chunk extracted pages individually, preserving section_name, page_number,
        source_type, extraction_method, and original_text.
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
        current_section = "General Information"

        for page_item in extracted_pages:
            page_num = int(page_item.get("page", 1))
            method = page_item.get("method", "PDF_TEXT")
            page_text = (page_item.get("text") or "").strip()

            if not page_text:
                continue

            segments = self._split_page_by_sections(page_text, current_section)
            if segments:
                current_section = segments[-1][0]

            for section_name, segment_text in segments:
                pieces = splitter.split_text(segment_text)
                for piece in pieces:
                    cleaned_piece = piece.strip()
                    if not cleaned_piece:
                        continue
                    chunks.append(
                        {
                            "chunk_id": f"chunk_{counter:03d}",
                            "document_id": document_id,
                            "page_number": page_num,
                            "section_name": section_name,
                            "source_type": method,
                            "extraction_method": method,
                            "original_text": cleaned_piece,
                            "text": cleaned_piece,
                        }
                    )
                    counter += 1

        return chunks


chunking_service = ChunkingService()
