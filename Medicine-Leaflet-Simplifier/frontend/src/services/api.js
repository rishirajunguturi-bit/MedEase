import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
  timeout: 120000,
});

/**
 * Check FastAPI backend health (GET /api/health).
 */
export async function getBackendHealth() {
  try {
    const { data } = await apiClient.get('/api/health');
    return data;
  } catch (error) {
    const message =
      error.response?.data?.detail || error.message || 'Backend health check failed.';
    throw new Error(message);
  }
}

/**
 * Upload a medicine leaflet (PDF, JPG, JPEG, PNG) to POST /api/upload.
 * Extracts text, chunks, generates embeddings, builds a FAISS index, and saves to MongoDB.
 */
export async function uploadLeaflet(file, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);

  try {
    const { data } = await apiClient.post('/api/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress,
    });
    return data;
  } catch (error) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      'Failed to upload and process medicine leaflet.';
    throw new Error(message);
  }
}

/**
 * Search the uploaded document's FAISS index via POST /api/search.
 */
export async function searchLeaflet({ documentId, question, topK = 5 }) {
  try {
    const { data } = await apiClient.post('/api/search', {
      document_id: documentId,
      question,
      top_k: topK,
    });
    return data;
  } catch (error) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      'Failed to search the uploaded medicine leaflet.';
    throw new Error(message);
  }
}

/**
 * Phase 4: Ask a natural-language question via POST /api/ask (FAISS + Gemini RAG).
 */
export async function askLeaflet({ documentId, question, topK = 5 }) {
  try {
    const { data } = await apiClient.post('/api/ask', {
      document_id: documentId,
      question,
      top_k: topK,
    });
    return data;
  } catch (error) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      'Could not generate an explanation from the medicine leaflet.';
    throw new Error(message);
  }
}

/**
 * Placeholder for Phase 5: Translate an AI explanation via POST /api/translate.
 */
export async function translateResponse({ text, targetLanguage }) {
  return {
    translatedText: text,
    targetLanguage,
    isDemoLocalOnly: true,
  };
}

/**
 * Placeholder for Phase 5: Fetch persisted conversation history via GET /api/history.
 */
export async function getChatHistory(documentId) {
  return {
    documentId,
    messages: [],
    isDemoLocalOnly: true,
  };
}

export default apiClient;
