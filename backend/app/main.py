from contextlib import asynccontextmanager
import logging
import threading

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database.mongodb import db_manager
from app.routes import ask, compare, health, history, identify, medicine, search, symptoms, transcribe, translate, upload
from app.services.embedding_service import embedding_service
from app.services.ocr_service import ocr_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


def _warmup_models() -> None:
    try:
        embedding_service.warmup()
        ocr_service.warmup()
    except Exception as exc:
        logging.getLogger(__name__).warning("Model warmup skipped: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db_manager.connect()
    threading.Thread(target=_warmup_models, daemon=True).start()
    yield
    await db_manager.disconnect()


app = FastAPI(
    title="Medicine Leaflet Simplifier API",
    description="FastAPI backend with PyMuPDF/EasyOCR extraction, SentenceTransformer embeddings, FAISS semantic search, and MongoDB persistence.",
    version="0.3.2",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.getLogger(__name__).exception("Unhandled error on %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=500,
        content={"success": False, "detail": "An unexpected server error occurred."},
    )


app.include_router(health.router)
app.include_router(upload.router)
app.include_router(search.router)
app.include_router(identify.router)
app.include_router(ask.router)
app.include_router(translate.router)
app.include_router(history.router)
app.include_router(compare.router)
app.include_router(medicine.router)
app.include_router(symptoms.router)
app.include_router(transcribe.router)


@app.get("/", tags=["Root"])
async def root():
    return {
        "message": "Welcome to the Medicine Leaflet Simplifier API.",
        "docs": "/docs",
        "health": "/api/health",
    }
