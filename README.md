# MedEase – AI-Powered Medicine Leaflet Simplifier & Health Guidance

## 1. Project Overview
MedEase is a full-stack Generative AI application that helps patients understand medicine package leaflets and tablet packaging in plain, accessible language—with **strict source citations**, **document-isolated RAG**, **medical safety guardrails**, **automatic medicine summaries & precaution highlights**, **medicine comparison**, **independent AI symptom guidance**, and **multilingual support**.

MedEase provides educational information only and never diagnoses conditions, prescribes medicines, or recommends personalized dosages.

---

## 2. Key Features
- **Automatic Medicine Summary & Quick Information Card**: Summarizes medicine name, active ingredient, strength, dosage form, manufacturer, and documented uses immediately after document processing.
- **Automatic Precaution & Warning Highlights**: Extracts and classifies contraindications, warnings, precautions, side effects, and interactions with expandable original leaflet wording and page numbers.
- **Context-Aware Conversational Leaflet Q&A**: Answers follow-up questions with pronoun resolution, medical terminology simplification, and supporting citations from the uploaded leaflet or verified external sources.
- **Medicine Packaging Recognition**: Uses EasyOCR and Gemini structured extraction for tablet strips/boxes, with confirmation prompts when identity is uncertain.
- **AI Symptom Guidance**: Separate educational symptom-check workflow with contextual follow-ups and backend-enforced urgent-care escalation (mentioning `112` in India).
- **Medicine Comparison**: Side-by-side comparison of two verified medicines across 9 parameters without recommending either product.
- **Multilingual Support**: Full UI and explanation translation across **English (`en`)**, **Telugu (`te`)**, **Hindi (`hi`)**, **Tamil (`ta`)**, and **Kannada (`kn`)**.
- **Background Document Processing**: Non-blocking upload job pipeline with real-time stage status polling and safe retry.

---

## 3. Technology Stack
- **Frontend:** React.js, Vite, Tailwind CSS, React Router DOM, Lucide React, Axios
- **Backend:** Python 3, FastAPI, Uvicorn, Pydantic Settings
- **Document & Image Processing:** PyMuPDF (`fitz`), EasyOCR, Pillow, NumPy
- **RAG & Vector Search:** LangChain Text Splitters, Sentence Transformers (`all-MiniLM-L6-v2` on CPU), FAISS (`IndexFlatIP`)
- **Generative AI & Translation:** Google Gemini API (`google-genai`), OpenFDA fallback
- **Database:** MongoDB (`motor` async driver) with automatic in-memory fallback when MongoDB is unavailable

---

## 4. Architecture Overview
1. **Upload & Background Job Pipeline**: `POST /api/upload` validates file signature/integrity, stores the file with a UUID prefix, and queues a `JobManager` task (`UPLOADED` → `EXTRACTING` → `IDENTIFYING` → `INDEXING` → `GENERATING_SUMMARY` → `EXTRACTING_PRECAUTIONS` → `COMPLETED`).
2. **Document Isolation**: Every uploaded leaflet gets its own `processed/documents/<document_id>/` and `vectorstore/documents/<document_id>/faiss.index`.
3. **Hybrid Grounded RAG**: `POST /api/ask` runs `SafetyService` first, searches the document's FAISS index, falls back to `ExternalMedicineService` only when leaflet context is insufficient, and returns structured citations.
4. **Independent Symptom Workflow**: `POST /api/symptoms/analyze` and `POST /api/symptoms/follow-up` run completely separate from uploaded medicine documents.

---

## 5. Project Folder Structure
```text
MedGenAi/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database/mongodb.py
│   │   ├── models/
│   │   ├── routes/
│   │   │   ├── ask.py
│   │   │   ├── compare.py
│   │   │   ├── health.py
│   │   │   ├── history.py
│   │   │   ├── identify.py
│   │   │   ├── medicine.py
│   │   │   ├── search.py
│   │   │   ├── symptoms.py
│   │   │   ├── translate.py
│   │   │   └── upload.py
│   │   ├── services/
│   │   └── utils/
│   ├── tests/
│   ├── uploads/
│   ├── processed/
│   ├── vectorstore/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── locales/
│   │   ├── pages/
│   │   ├── services/api.js
│   │   └── utils/
│   └── package.json
└── README.md
```

---

## 6. Installation Instructions

### Backend
```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

### Frontend
```bash
cd frontend
npm install
```

---

## 7. Environment Variable Configuration

Create `backend/.env` (never commit real keys):
```env
GEMINI_API_KEY=your_google_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
MONGODB_URI=mongodb://localhost:27017
DATABASE_NAME=medicine_leaflet_db
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
MAX_FILE_SIZE_MB=10
```

Create `frontend/.env`:
```env
VITE_API_BASE_URL=http://localhost:8000
```

---

## 8. Backend Startup Instructions
```bash
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000
```
API documentation is available at `http://localhost:8000/docs`.

---

## 9. Frontend Startup Instructions
```bash
cd frontend
npm run dev
```
The web application runs at `http://localhost:5173`.

---

## 10. API Overview
- `GET /api/health` — Backend, MongoDB, and Gemini configuration status
- `POST /api/upload` — Validate and queue leaflet/packaging processing (`processing_id`)
- `GET /api/jobs/{job_id}` — Poll background processing status and timings
- `POST /api/jobs/{job_id}/retry` — Retry a failed processing job
- `GET /api/documents` — List documents for an anonymous visitor ID
- `DELETE /api/documents/{document_id}` — Delete document, FAISS index, and chat history (ownership-checked)
- `POST /api/identify-medicine` — Identify or confirm structured medicine details
- `POST /api/medicine/summary` — Generate grounded Medicine Overview & Quick Information Card
- `GET /api/documents/{document_id}/warnings` — Extract grounded Precautions & Warnings
- `POST /api/search` — Document-isolated FAISS semantic search
- `POST /api/ask` — Context-aware conversational Hybrid RAG Q&A
- `POST /api/compare` — Compare two verified medicines side-by-side
- `POST /api/symptoms/analyze` & `POST /api/symptoms/follow-up` — Independent AI Symptom Guidance
- `POST /api/translate` — Translate text into `en`, `te`, `hi`, `ta`, or `kn`
- `GET /api/history` & `DELETE /api/history` — Retrieve or clear isolated conversation history

---

## 11. Testing Instructions
```bash
# Backend automated tests:
cd backend
.\.venv\Scripts\pytest.exe -v tests/test_stage_d_conversational.py tests/test_stage_d_intelligence.py tests/test_stage_f_qa.py

# Frontend production build check:
cd frontend
npm run build
```

---

## 12. Known Limitations
- **Anonymous Sessions**: MedEase uses browser-scoped anonymous visitor/conversation IDs instead of user accounts; clearing browser storage removes local document links.
- **CPU OCR Latency**: EasyOCR on CPU takes ~4–5s for packaging images and ~20s for full-page scanned PDFs (mitigated by background processing).
- **In-Memory Job Registry**: Active `JobManager` statuses reset if the FastAPI server restarts mid-job.
