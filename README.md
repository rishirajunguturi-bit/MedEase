# Medicine Leaflet Simplifier (MedLeafletAI)

An AI-powered full-stack Generative AI application that helps patients understand dense medicine package leaflets in plain language with **strict source citations**, **document-isolated RAG**, **medical safety guardrails**, and **multilingual translation** (English, Telugu, Hindi, Tamil, Kannada).

## Tech Stack

- **Frontend:** React.js, Vite, Tailwind CSS, Lucide React, Axios
- **Backend:** Python, FastAPI, Uvicorn
- **Document Processing:** PyMuPDF (PDF text extraction) + EasyOCR (image & scanned PDF OCR)
- **RAG Pipeline:** LangChain text splitters, Sentence Transformers (`all-MiniLM-L6-v2`), FAISS (document-isolated vector stores)
- **Generative AI & Translation:** Google Gemini API (`google-genai`), with extensible provider architecture for future **IndicTrans2** integration
- **Database:** MongoDB (via `motor`) for document metadata, timestamps, conversation history, and language preferences

---

## Setup Instructions

### 1. Configure Environment Variables

Copy `.env.example` or update `backend/.env` and `frontend/.env`:

**`backend/.env`**
```env
GEMINI_API_KEY=your_google_gemini_api_key_here
MONGODB_URI=mongodb://localhost:27017
DATABASE_NAME=medicine_leaflet_db
```

**`frontend/.env`**
```env
VITE_API_BASE_URL=http://localhost:8000
```

> Never commit real API keys or `.env` files to version control.

---

### 2. Backend Setup & Run

```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend API docs will be available at `http://localhost:8000/docs`.

---

### 3. Frontend Setup & Run

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend will be available at `http://localhost:5173`.

---

## API Endpoints

- `GET /api/health` — Backend health, MongoDB status, and Gemini configuration check
- `POST /api/upload` — Upload PDF/JPG/JPEG/PNG leaflet, extract text, chunk, embed, and build isolated FAISS index
- `GET /api/documents` — List recently uploaded leaflets
- `POST /api/chat` — Ask questions grounded strictly in the active leaflet with safety checks and citations
- `POST /api/translate` — Translate simplified explanations into English, Telugu, Hindi, Tamil, or Kannada
- `GET /api/history` — Retrieve persisted conversation history
