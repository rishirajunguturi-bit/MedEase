# MedEase — AI-Powered Medicine Leaflet Simplifier & Health Guidance

MedEase is a full-stack Generative AI web application that translates dense medicine package leaflets, tablet strips, and box packaging into plain, patient-friendly language. It combines **document-isolated Retrieval-Augmented Generation (RAG)**, **strict source citations**, **medical safety guardrails**, **live camera capture**, **voice-to-text input**, **medicine comparison**, **independent symptom guidance**, and **multilingual support** across five languages.

> **Medical Disclaimer:** MedEase provides educational information only. It does **not** diagnose medical conditions, prescribe medicines, or recommend personalized dosages. Always consult a qualified doctor or pharmacist before making medication or treatment decisions.

---

## Table of Contents

- [Key Features](#key-features)
- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [Environment Configuration](#environment-configuration)
- [Running the Application](#running-the-application)
- [Frontend Routes](#frontend-routes)
- [API Reference](#api-reference)
- [Testing & Build](#testing--build)
- [Troubleshooting & Known Limitations](#troubleshooting--known-limitations)

---

## Key Features

- **Document Upload & Live Camera Capture:** Upload PDF leaflets or packaging images (`PDF`, `JPG`, `JPEG`, `PNG`, max 10 MB), or capture photos directly from a mobile or desktop camera using the browser MediaDevices API (`facingMode: "environment"` rear-camera preference, canvas JPEG encoding, preview/retake/confirm, and full stream cleanup). Captured photos flow through the exact same `POST /api/upload` pipeline as file uploads.
- **Background Document Processing Pipeline:** Non-blocking uploads return a `processing_id` immediately and process asynchronously through tracked stages:
  `UPLOADED` → `EXTRACTING` → `IDENTIFYING` → `INDEXING` → `GENERATING_SUMMARY` → `EXTRACTING_PRECAUTIONS` → `COMPLETED` (with safe retry support).
- **Automatic Medicine Summary & Quick Info Card:** Extracts and summarizes brand name, active ingredient(s), strength, dosage form, manufacturer, and documented uses immediately after processing.
- **Precaution & Warning Highlights:** Automatically extracts and classifies contraindications, warnings, precautions, side effects, and drug interactions alongside expandable original wording and page numbers.
- **Context-Aware Conversational Leaflet Q&A:** Answers follow-up questions with pronoun resolution, plain-language medical term explanations, and strict source citations from the uploaded leaflet (or verified external medical sources when leaflet context is insufficient). Includes one-click **New conversation**, **Clear**, and stale-index recovery (**Remove & Re-upload**).
- **Voice Input & Transcription:** Supports browser Web Speech API dictation with automatic fallback to `MediaRecorder` + Gemini audio transcription (`POST /api/transcribe`).
- **Medicine Packaging Recognition:** Uses EasyOCR and Gemini structured extraction for tablet strips/boxes, with user confirmation prompts when extracted identity details are uncertain.
- **Side-by-Side Medicine Comparison:** Compares two verified medicines neutrally across key parameters without recommending either product.
- **AI Symptom Guidance:** Independent educational symptom analysis and follow-up workflow with backend-enforced urgent-care escalation (separate from uploaded medicine documents).
- **Multilingual Support:** Full UI and explanation translation across **English (`en`)**, **Telugu (`te`)**, **Hindi (`hi`)**, **Tamil (`ta`)**, and **Kannada (`kn`)**.
- **Document & History Management:** Manage uploaded leaflets and isolated conversation sessions from the browser with server-side deletion of raw files, processed chunks, FAISS indexes, and chat history.

---

## Architecture Overview

```mermaid
flowchart LR
    U["User Browser (React + Vite)"] -->|"File Upload / Live Camera"| API["FastAPI Backend"]
    U -->|"Voice Audio / Text Q&A"| API
    API -->|"Validate & Save"| STORE["uploads/"]
    API -->|"Queue Job"| JM["JobManager (Background Tasks)"]
    JM -->|"PDF Text / EasyOCR"| EXT["Document & OCR Service"]
    EXT -->|"Section-Aware Chunks"| EMB["Sentence Transformers (CPU)"]
    EMB -->|"Embeddings"| VS["FAISS Index (Document-Isolated)"]
    EXT -->|"Structured Extraction"| GEM["Google Gemini API"]
    API -->|"Safety Check"| SAFE["SafetyService"]
    SAFE -->|"Hybrid Search"| VS
    VS -->|"Grounded Context"| GEM
    API -->|"Fallback if Needed"| FDA["ExternalMedicineService"]
    API -->|"History & Metadata"| DB["MongoDB (In-Memory Fallback)"]
```

- **Document Isolation:** Every uploaded document receives its own `backend/processed/documents/<document_id>/` and `backend/vectorstore/documents/<document_id>/faiss.index`.
- **Graceful Database Fallback:** Connects to MongoDB via `motor` when available and automatically falls back to an in-memory store for local sessions if MongoDB is unreachable.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite, Tailwind CSS 3, React Router DOM 7, Axios, Lucide React, Lenis |
| **Backend** | Python 3, FastAPI 0.115, Uvicorn, Pydantic v2 & Pydantic Settings |
| **Document & Image Processing** | PyMuPDF (`fitz`), EasyOCR 1.7, Pillow, NumPy |
| **RAG & Vector Search** | LangChain Text Splitters, Sentence Transformers (`all-MiniLM-L6-v2`), FAISS CPU (`IndexFlatIP`) |
| **Generative AI & Voice** | Google Gemini API (`google-genai`), OpenFDA fallback, Web Speech API + `MediaRecorder` |
| **Database** | MongoDB (`pymongo` + `motor`) with automatic in-memory fallback |
| **Testing** | Pytest, HTTPX |

---

## Project Structure

```text
MedEase/
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                      # FastAPI app, CORS, router registration
│   │   ├── config.py                    # Pydantic Settings (loads backend/.env)
│   │   ├── database/
│   │   │   └── mongodb.py               # Async MongoDB client + in-memory fallback
│   │   ├── models/
│   │   │   ├── chat.py
│   │   │   ├── document.py
│   │   │   └── user.py
│   │   ├── routes/
│   │   │   ├── ask.py                   # POST /api/ask (Conversational Hybrid RAG)
│   │   │   ├── compare.py               # POST /api/compare
│   │   │   ├── health.py                # GET /api/health
│   │   │   ├── history.py               # GET, DELETE /api/history
│   │   │   ├── identify.py              # POST /api/identify-medicine
│   │   │   ├── medicine.py              # POST /api/medicine/summary, GET /api/documents/{id}/warnings
│   │   │   ├── search.py                # POST /api/search
│   │   │   ├── symptoms.py              # POST /api/symptoms/analyze, /follow-up
│   │   │   ├── transcribe.py            # POST /api/transcribe (Gemini voice fallback)
│   │   │   ├── translate.py             # POST /api/translate
│   │   │   └── upload.py                # POST /api/upload, /api/jobs/*, /api/documents/*
│   │   ├── services/
│   │   │   ├── chunking_service.py
│   │   │   ├── comparison_service.py
│   │   │   ├── document_service.py
│   │   │   ├── embedding_service.py
│   │   │   ├── external_medicine_service.py
│   │   │   ├── job_manager.py
│   │   │   ├── llm_service.py
│   │   │   ├── medicine_identification_service.py
│   │   │   ├── medicine_intelligence_service.py
│   │   │   ├── ocr_service.py
│   │   │   ├── pdf_extractor.py
│   │   │   ├── rag_service.py
│   │   │   ├── retrieval_service.py
│   │   │   ├── safety_service.py
│   │   │   ├── symptom_service.py
│   │   │   ├── text_processor.py
│   │   │   ├── translation_service.py
│   │   │   ├── vector_store.py
│   │   │   └── vectorstore_service.py
│   │   └── utils/
│   │       ├── file_validator.py
│   │       ├── metadata_manager.py
│   │       ├── prompts.py
│   │       └── timing.py
│   ├── tests/                           # Pytest suites (upload, RAG, multilingual, QA)
│   ├── uploads/                         # Raw uploaded PDFs and images (gitignored)
│   ├── processed/                       # Extracted text, chunks, embeddings (gitignored)
│   └── vectorstore/                     # Per-document FAISS indexes (gitignored)
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── App.jsx                      # Client-side routes
        ├── components/
        │   ├── CameraCapture.jsx        # Live camera capture (MediaDevices + Canvas)
        │   ├── ChatMessage.jsx
        │   ├── ChatWindow.jsx           # Chat UI, voice input, empty/error states
        │   ├── FeatureCard.jsx
        │   ├── FileUpload.jsx           # Drag-and-drop upload + camera integration + job polling
        │   ├── Footer.jsx
        │   ├── LanguageSelector.jsx
        │   ├── LoadingSpinner.jsx
        │   ├── MedicineOverviewCard.jsx
        │   ├── Navbar.jsx
        │   ├── PrecautionHighlights.jsx
        │   ├── SmoothScroll.jsx
        │   ├── SourceCitation.jsx
        │   └── WarningCard.jsx
        ├── layouts/
        │   ├── DashboardLayout.jsx
        │   └── PublicLayout.jsx
        ├── locales/                     # en.json, hi.json, kn.json, ta.json, te.json
        ├── pages/
        │   ├── AboutUsPage.jsx
        │   ├── ChatPage.jsx
        │   ├── ComparePage.jsx
        │   ├── Dashboard.jsx
        │   ├── HistoryPage.jsx
        │   ├── Home.jsx
        │   ├── PrivacyPolicyPage.jsx
        │   └── SymptomGuidancePage.jsx
        ├── services/
        │   └── api.js                   # Axios client & API helpers
        └── utils/
            ├── i18n.jsx
            └── session.js
```

---

## Prerequisites

- **Python** 3.10+
- **Node.js** 18+ and **npm**
- **Google Gemini API key** (required for AI summaries, Q&A, identification, translation, symptom guidance, and voice transcription)
- **MongoDB** (optional — the backend falls back to in-memory storage if MongoDB is unavailable locally)

---

## Installation & Setup

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
```

---

## Environment Configuration

Create `backend/.env` and `frontend/.env` (both are gitignored — never commit real API keys).

### `backend/.env`

| Variable | Default in `config.py` | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | `""` | **Required.** Your Google Gemini API key. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model ID used for generation, extraction, and transcription. |
| `MONGODB_URI` | `mongodb://localhost:27017` | MongoDB connection string. |
| `DATABASE_NAME` | `medicine_leaflet_db` | MongoDB database name. |
| `EMBEDDING_MODEL` | `sentence-transformers/all-MiniLM-L6-v2` | Sentence Transformers model for chunk embeddings. |
| `OCR_LANGUAGES` | `en` | Comma-separated EasyOCR language codes. |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins. |
| `MAX_FILE_SIZE_MB` | `10` | Maximum allowed upload file size (in MB). |

Example `backend/.env`:

```env
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
MAX_FILE_SIZE_MB=10
OCR_LANGUAGES=en
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
MONGODB_URI=mongodb://localhost:27017
DATABASE_NAME=medicine_leaflet_db
GEMINI_API_KEY=your_google_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```

### `frontend/.env`

```env
VITE_API_BASE_URL=http://localhost:8000
```

> **Note:** The root `.env.example` lists `gemini-2.5-flash` and `MAX_FILE_SIZE_MB=20`, while `backend/.env.example` and `backend/app/config.py` default to `gemini-3.5-flash-lite` and `MAX_FILE_SIZE_MB=10`. Adjust `backend/.env` to match the Gemini model available to your API key.

---

## Running the Application

### Start the Backend (Port 8000)

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000
```

Interactive OpenAPI docs are available at `http://localhost:8000/docs`.

### Start the Frontend (Port 5173)

```powershell
cd frontend
npm run dev
```

Open the app at `http://localhost:5173`.

---

## Frontend Routes

| Route | Layout | Description |
| --- | --- | --- |
| `/` | Public | Landing page |
| `/about` | Public | About MedEase |
| `/privacy` | Public | Privacy Policy |
| `/dashboard` | Dashboard | File upload, live camera capture, and recent documents |
| `/chat` | Dashboard | Tabbed workspace (Chat, Overview, Precautions, Source Text) |
| `/compare` | Dashboard | Neutral side-by-side comparison of two medicines |
| `/symptoms` | Dashboard | Independent AI symptom guidance & follow-ups |
| `/history` | Dashboard | Manage uploaded documents and conversation history |

---

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Backend, MongoDB, and Gemini configuration status |
| `POST` | `/api/upload` | Validate (`PDF`/`JPG`/`JPEG`/`PNG`) and queue background processing |
| `GET` | `/api/jobs/{job_id}` | Poll background processing status, stages, and timings |
| `POST` | `/api/jobs/{job_id}/retry` | Retry a failed processing job |
| `GET` | `/api/documents` | List documents for an anonymous visitor ID |
| `DELETE` | `/api/documents/{document_id}` | Delete raw file, processed data, FAISS index, and chat history |
| `POST` | `/api/identify-medicine` | Identify or confirm structured medicine details |
| `POST` | `/api/medicine/summary` | Generate grounded Medicine Overview & Quick Info Card |
| `GET` | `/api/documents/{document_id}/warnings` | Extract grounded Precautions & Warnings |
| `POST` | `/api/search` | Document-isolated FAISS hybrid semantic search |
| `POST` | `/api/ask` | Context-aware conversational Hybrid RAG Q&A |
| `POST` | `/api/compare` | Compare two verified medicines side-by-side |
| `POST` | `/api/symptoms/analyze` | Analyze user-described symptoms independently |
| `POST` | `/api/symptoms/follow-up` | Continue an active symptom guidance session |
| `POST` | `/api/translate` | Translate text into `en`, `te`, `hi`, `ta`, or `kn` |
| `POST` | `/api/transcribe` | Transcribe short audio recordings via Gemini |
| `GET` | `/api/history` | Retrieve isolated conversation history |
| `DELETE` | `/api/history` | Clear isolated conversation history |

---

## Testing & Build

### Backend Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v tests/test_stage_d_conversational.py tests/test_stage_d_intelligence.py tests/test_stage_f_qa.py
```

Additional test suites in `backend/tests/` cover upload validation (`test_phase2_upload.py`), chunking & embeddings (`test_phase3_1_chunking_embeddings.py`), FAISS search (`test_phase3_2_faiss_search.py`), hybrid RAG (`test_phase4_rag.py`, `test_phase4_1_hybrid_rag.py`), multilingual support (`test_phase5_multilingual.py`), stabilization (`test_stage_a_stabilization.py`), enhancements (`test_stage_b_enhancements.py`), and end-to-end pipeline checks (`test_pipeline.py`).

### Frontend Production Build

```powershell
cd frontend
npm run build
```

---

## Troubleshooting & Known Limitations

- **`FAISS index not found for document '<id>'`:** Occurs when a browser's `localStorage` references a document that no longer exists on the server (for example, after cloning a fresh repo where `backend/uploads/`, `backend/processed/`, and `backend/vectorstore/` are empty/gitignored). Click **Remove & Re-upload** in the error banner (or delete it from **Chat History**) and upload the leaflet or photo again.
- **Camera & Microphone Permissions:** Live camera capture (`getUserMedia`) and voice recording require a secure context (`https://`, `localhost`, or `127.0.0.1`).
- **Anonymous Sessions:** MedEase uses browser-scoped visitor/conversation IDs (`localStorage` / `sessionStorage`) instead of user accounts; clearing browser storage removes local document links.
- **CPU OCR Latency:** EasyOCR on CPU takes roughly 4–5 seconds for packaging images and longer for multi-page scanned PDFs (handled asynchronously by `JobManager`).
- **In-Memory Job Registry:** Active `JobManager` statuses reset if the FastAPI server restarts mid-job.
- **In-Memory MongoDB Fallback:** When MongoDB is not running locally, documents and chat history are stored in memory only and reset on backend restart.
