from typing import List, Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.config import settings
from app.services.medicine_identification_service import medicine_identification_service
from app.services.retrieval_service import retrieval_service
from app.utils.metadata_manager import metadata_manager

router = APIRouter(prefix="/api", tags=["Medicine Identification"])


class IdentifyMedicineRequest(BaseModel):
    document_id: Optional[str] = None
    text: Optional[str] = None
    confirmed_medicine_name: Optional[str] = None
    confirmed_active_ingredient: Optional[str] = None
    confirmed_strength: Optional[str] = None
    confirmed_dosage_form: Optional[str] = None
    confirmed_manufacturer: Optional[str] = None
    confirmed_combination_ingredients: Optional[List[str]] = None


@router.post("/identify-medicine")
async def identify_medicine(request: IdentifyMedicineRequest):
    """
    Identify structured medicine details from an uploaded document or raw text,
    or save user-confirmed medicine details.
    """
    if request.confirmed_medicine_name or request.confirmed_active_ingredient:
        brand = (request.confirmed_medicine_name or "").strip() or None
        ingredient = (request.confirmed_active_ingredient or "").strip() or None
        strength = (request.confirmed_strength or "").strip() or None
        dosage_form = (request.confirmed_dosage_form or "").strip() or None
        manufacturer = (request.confirmed_manufacturer or "").strip() or None
        combo = request.confirmed_combination_ingredients or ([ingredient] if ingredient else [])
        missing = medicine_identification_service._compute_missing_fields(
            brand, ingredient, strength, dosage_form, manufacturer
        )
        confirmed = {
            "brand_name": brand,
            "medicine_name": brand,
            "active_ingredient": ingredient,
            "combination_ingredients": combo,
            "strength": strength,
            "dosage_form": dosage_form,
            "manufacturer": manufacturer,
            "packaging_details": None,
            "missing_fields": missing,
            "identification_status": "identified",
            "needs_confirmation": False,
            "confirmation_prompt": None,
        }
        if request.document_id:
            metadata_manager.update_medicine_identification(request.document_id, confirmed)
            # Invalidate cached summaries so the confirmed identity triggers a fresh summary
            doc_dir = settings.PROCESSED_DIR / request.document_id.strip()
            if doc_dir.exists():
                for cache_file in doc_dir.glob("summary_*.json"):
                    cache_file.unlink(missing_ok=True)
        return {"document_id": request.document_id, **confirmed}

    if request.document_id:
        retrieval_service._ensure_index_ready(request.document_id)
        meta = metadata_manager.load_metadata(request.document_id)
        if not meta:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Document '{request.document_id}' not found.",
            )
        if meta.get("medicine_identification"):
            return {"document_id": request.document_id, **meta["medicine_identification"]}

        combined = "\n".join(c.get("text", "") for c in meta.get("chunks", [])[:4])
        identified = medicine_identification_service.identify_from_text(combined)
        metadata_manager.update_medicine_identification(request.document_id, identified)
        return {"document_id": request.document_id, **identified}

    if request.text and request.text.strip():
        identified = medicine_identification_service.identify_from_text(request.text)
        return {"document_id": None, **identified}

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Provide either 'document_id' or 'text' to identify a medicine.",
    )
