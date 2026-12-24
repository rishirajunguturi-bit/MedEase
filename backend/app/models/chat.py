from datetime import datetime, timezone
from typing import List, Optional
from pydantic import BaseModel, Field


class SourceCitation(BaseModel):
    """Exact provenance citation from the uploaded medicine leaflet."""

    page_number: int = Field(ge=1)
    section_name: str
    original_text: str


class StructuredAnswer(BaseModel):
    """Structured sections rendered in the chat UI. Unsupported sections remain None."""

    simple_explanation: Optional[str] = None
    important_warnings: Optional[str] = None
    side_effects: Optional[str] = None
    precautions: Optional[str] = None


class ChatRequest(BaseModel):
    """Incoming user question for a specific uploaded document."""

    document_id: str = Field(..., min_length=1)
    question: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="English")
    user_id: str = Field(default="default_user")


class ChatResponse(BaseModel):
    """Grounded response returned by the RAG + Safety + Gemini pipeline."""

    document_id: str
    medicine_name: str
    question: str
    language: str
    safety_triggered: bool = False
    safety_category: Optional[str] = None
    insufficient_info: bool = False
    structured_answer: StructuredAnswer
    citations: List[SourceCitation] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TranslateRequest(BaseModel):
    """Request to translate an explanation into a supported target language."""

    text: Optional[str] = None
    structured_answer: Optional[StructuredAnswer] = None
    target_language: str = Field(..., min_length=2)
    source_language: str = Field(default="English")
    medicine_name: Optional[str] = None


class TranslateResponse(BaseModel):
    """Translated explanation preserving medical meaning and warning severity."""

    target_language: str
    translated_text: Optional[str] = None
    translated_structured_answer: Optional[StructuredAnswer] = None
    provider: str = "gemini"


class ChatMessageRecord(BaseModel):
    """Persisted conversation turn in MongoDB."""

    message_id: str
    conversation_id: str = "default"
    document_id: str
    user_id: str = "default_user"
    question: str
    language: str = "en"
    safety_triggered: bool = False
    safety_category: Optional[str] = None
    insufficient_info: bool = False
    structured_answer: StructuredAnswer
    citations: List[SourceCitation] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class HistoryResponse(BaseModel):
    """Conversation history."""

    conversation_id: Optional[str] = None
    document_id: Optional[str] = None
    messages: List[ChatMessageRecord] = Field(default_factory=list)
