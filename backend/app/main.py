from contextlib import asynccontextmanager
import logging
import os
import secrets
import time

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from prometheus_client import Gauge
from prometheus_fastapi_instrumentator import Instrumentator
import psutil

from app.config import settings
from app.database.mongodb import db_manager


from app.routes import (
    ask,
    compare,
    health,
    history,
    identify,
    medicine,
    search,
    symptoms,
    transcribe,
    translate,
    upload,
)


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Connect to MongoDB during application startup.
    await db_manager.connect()

    # AI models will be initialized when their services actually need them.
    yield

    # Close MongoDB connection during shutdown.
    await db_manager.disconnect()


app = FastAPI(
    title="Medicine Leaflet Simplifier API",
    description=(
        "FastAPI backend with PyMuPDF/EasyOCR extraction, "
        "SentenceTransformer embeddings, FAISS semantic search, "
        "and MongoDB persistence."
    ),
    version="0.3.2",
    lifespan=lifespan,
)

_metrics_security = HTTPBasic(auto_error=False)


def verify_metrics_auth(credentials: HTTPBasicCredentials | None = Depends(_metrics_security)):
    expected_user = os.getenv("METRICS_USERNAME", "").strip()
    expected_pass = os.getenv("METRICS_PASSWORD", "").strip()
    if not expected_user or not expected_pass:
        return  # No auth configured — keep /metrics open for local/dev use
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Metrics authentication required",
            headers={"WWW-Authenticate": "Basic"},
        )
    valid_user = secrets.compare_digest(credentials.username, expected_user)
    valid_pass = secrets.compare_digest(credentials.password, expected_pass)
    if not (valid_user and valid_pass):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid metrics credentials",
            headers={"WWW-Authenticate": "Basic"},
        )


Instrumentator().instrument(app).expose(
    app,
    endpoint="/metrics",
    include_in_schema=False,
    dependencies=[Depends(verify_metrics_auth)],
)

# Custom Prometheus metrics for Grafana dashboard cards
ACTIVE_USERS_5M = Gauge(
    "medease_active_users_5m",
    "Unique clients seen in the last 5 minutes",
)
CPU_USAGE_PERCENT = Gauge(
    "medease_cpu_usage_percent",
    "Current CPU usage percentage",
)
MEMORY_USAGE_PERCENT = Gauge(
    "medease_memory_usage_percent",
    "Current RAM usage percentage",
)
DISK_USAGE_PERCENT = Gauge(
    "medease_disk_usage_percent",
    "Current disk usage percentage",
)

_RECENT_CLIENTS: dict[str, float] = {}
_ACTIVE_WINDOW_SECONDS = 300


@app.middleware("http")
async def track_grafana_metrics(request: Request, call_next):
    path = request.url.path
    if path not in ("/metrics", "/api/health", "/favicon.ico") and request.method != "OPTIONS":
        now = time.time()
        visitor_id = request.headers.get("x-visitor-id", "").strip()
        if visitor_id:
            client_id = visitor_id[:128]
        else:
            forwarded = request.headers.get("x-forwarded-for", "")
            client_id = forwarded.split(",")[0].strip() if forwarded else (
                request.client.host if request.client else "unknown"
            )
        _RECENT_CLIENTS[client_id] = now
        cutoff = now - _ACTIVE_WINDOW_SECONDS
        stale = [k for k, ts in _RECENT_CLIENTS.items() if ts < cutoff]
        for k in stale:
            _RECENT_CLIENTS.pop(k, None)
        ACTIVE_USERS_5M.set(len(_RECENT_CLIENTS))
    elif path == "/metrics":
        now = time.time()
        cutoff = now - _ACTIVE_WINDOW_SECONDS
        stale = [k for k, ts in _RECENT_CLIENTS.items() if ts < cutoff]
        for k in stale:
            _RECENT_CLIENTS.pop(k, None)
        ACTIVE_USERS_5M.set(len(_RECENT_CLIENTS))
        CPU_USAGE_PERCENT.set(psutil.cpu_percent(interval=None))
        MEMORY_USAGE_PERCENT.set(psutil.virtual_memory().percent)
        DISK_USAGE_PERCENT.set(psutil.disk_usage("/").percent)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.getLogger(__name__).exception(
        "Unhandled error on %s: %s",
        request.url.path,
        exc,
    )

    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "detail": "An unexpected server error occurred.",
        },
    )


# Register all API routes.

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