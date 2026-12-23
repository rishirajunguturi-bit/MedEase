from datetime import datetime, timezone
from pydantic import BaseModel, Field


SUPPORTED_LANGUAGES = ["English", "Telugu", "Hindi", "Tamil", "Kannada"]


class UserSession(BaseModel):
    """Represents a user session and language preference."""

    user_id: str = Field(default="default_user")
    preferred_language: str = Field(default="English")
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
