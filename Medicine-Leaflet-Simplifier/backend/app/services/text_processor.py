import re


class TextProcessor:
    """
    Cleans extracted medicine leaflet text while strictly preserving
    medical terminology, numerical values, medicine names, warnings, and dosage details.
    """

    @staticmethod
    def clean_text(raw_text: str) -> str:
        """Normalize line breaks and whitespace without altering medical meaning."""
        if not raw_text:
            return ""

        # Normalize Windows/Mac line endings to Unix newlines
        text = raw_text.replace("\r\n", "\n").replace("\r", "\n")

        # Remove non-printable control characters except newlines and tabs
        text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)

        # Collapse repeated spaces/tabs on each line while preserving line structure
        cleaned_lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
        text = "\n".join(cleaned_lines)

        # Collapse 3+ consecutive newlines into a single blank line
        text = re.sub(r"\n{3,}", "\n\n", text)

        return text.strip()


text_processor = TextProcessor()
