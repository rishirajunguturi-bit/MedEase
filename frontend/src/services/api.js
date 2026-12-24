import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 120000,
});

function extractApiError(error, fallbackMessage) {
  if (error.code === 'ECONNABORTED') {
    return 'Request timed out while waiting for the server. Please try again.';
  }
  if (!error.response) {
    return `Cannot connect to the FastAPI backend at ${BASE_URL}. Please ensure the backend server is running.`;
  }
  const detail = error.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  return error.message || fallbackMessage;
}

/**
 * Check FastAPI backend health (GET /api/health).
 */
export async function getBackendHealth() {
  try {
    const { data } = await apiClient.get('/api/health');
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Backend health check failed.'));
  }
}

/**
 * Upload a medicine leaflet or packaging image to POST /api/upload.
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
    throw new Error(
      extractApiError(error, 'Failed to upload and process medicine leaflet.')
    );
  }
}

/**
 * Identify or confirm medicine details via POST /api/identify-medicine.
 */
export async function identifyMedicine({
  documentId = null,
  text = null,
  confirmedMedicineName = null,
  confirmedActiveIngredient = null,
  confirmedStrength = null,
  confirmedManufacturer = null,
}) {
  try {
    const { data } = await apiClient.post('/api/identify-medicine', {
      document_id: documentId,
      text,
      confirmed_medicine_name: confirmedMedicineName,
      confirmed_active_ingredient: confirmedActiveIngredient,
      confirmed_strength: confirmedStrength,
      confirmed_manufacturer: confirmedManufacturer,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not identify medicine details.'));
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
    throw new Error(
      extractApiError(error, 'Failed to search the uploaded medicine leaflet.')
    );
  }
}

/**
 * Phase 5 Multilingual Hybrid RAG endpoint: POST /api/ask.
 */
export async function askLeaflet({ documentId, question, language = 'en', topK = 5 }) {
  try {
    const { data } = await apiClient.post('/api/ask', {
      document_id: documentId,
      question,
      language,
      top_k: topK,
    });
    return data;
  } catch (error) {
    throw new Error(
      extractApiError(error, 'Could not generate an explanation from the medicine leaflet.')
    );
  }
}

/**
 * Phase 5: Translate an explanation via POST /api/translate.
 */
export async function translateText({ text, targetLanguage }) {
  try {
    const { data } = await apiClient.post('/api/translate', {
      text,
      target_language: targetLanguage,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not translate the explanation.'));
  }
}

export async function getChatHistory(documentId) {
  return {
    documentId,
    messages: [],
    isDemoLocalOnly: true,
  };
}

export default apiClient;
