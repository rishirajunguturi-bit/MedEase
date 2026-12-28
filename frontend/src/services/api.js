import axios from 'axios';
import { getAnonymousVisitorId } from '../utils/session';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 120000,
});

apiClient.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  config.headers['X-Visitor-Id'] = getAnonymousVisitorId();
  return config;
});

function extractApiError(error, fallbackMessage) {
  if (error.code === 'ECONNABORTED') {
    return 'Request timed out while waiting for the server. Please try again.';
  }
  if (!error.response) {
    return `Backend unavailable at ${BASE_URL}. Please ensure the FastAPI server is running.`;
  }

  const statusCode = error.response.status;
  const detail = error.response?.data?.detail;

  if (statusCode === 404) {
    return typeof detail === 'string' && detail.trim()
      ? detail
      : 'Document not found. Please re-upload your medicine leaflet.';
  }
  if (statusCode === 400 || statusCode === 422) {
    return typeof detail === 'string' && detail.trim()
      ? detail
      : 'Invalid request. Please check your input and try again.';
  }
  if (statusCode === 429 || statusCode === 502 || statusCode === 503 || statusCode === 504) {
    return typeof detail === 'string' && detail.trim()
      ? detail
      : 'AI service is temporarily unavailable. Please try again shortly.';
  }

  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  return error.message || fallbackMessage;
}

/**
 * Check FastAPI backend health (GET /api/health) with 1 retry on transient failure.
 */
export async function getBackendHealth() {
  try {
    const { data } = await apiClient.get('/api/health', { timeout: 8000 });
    return data;
  } catch (firstErr) {
    try {
      const { data } = await apiClient.get('/api/health', { timeout: 8000 });
      return data;
    } catch {
      throw new Error(extractApiError(firstErr, 'Backend health check failed.'));
    }
  }
}

/**
 * Upload a medicine leaflet or packaging image to POST /api/upload.
 * Returns { document_id, processing_id, status } immediately for background polling.
 */
export async function uploadLeaflet(file, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('user_id', getAnonymousVisitorId());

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
 * Poll background processing status via GET /api/jobs/:jobId.
 */
export async function getJobStatus(jobId) {
  try {
    const { data } = await apiClient.get(`/api/jobs/${encodeURIComponent(jobId)}`, {
      timeout: 15000,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not check processing status.'));
  }
}

/**
 * Retry a failed background processing job via POST /api/jobs/:jobId/retry.
 */
export async function retryJob(jobId) {
  try {
    const { data } = await apiClient.post(`/api/jobs/${encodeURIComponent(jobId)}/retry`);
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not retry processing job.'));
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
  confirmedDosageForm = null,
  confirmedManufacturer = null,
}) {
  try {
    const { data } = await apiClient.post('/api/identify-medicine', {
      document_id: documentId,
      text,
      confirmed_medicine_name: confirmedMedicineName,
      confirmed_active_ingredient: confirmedActiveIngredient,
      confirmed_strength: confirmedStrength,
      confirmed_dosage_form: confirmedDosageForm,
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
 * Primary question-answering endpoint: POST /api/ask.
 */
export async function askLeaflet({
  documentId,
  conversationId = null,
  question,
  language = 'en',
  topK = 5,
  conversationHistory = [],
}) {
  try {
    const { data } = await apiClient.post('/api/ask', {
      document_id: documentId,
      conversation_id: conversationId,
      question,
      language,
      top_k: topK,
      conversation_history: conversationHistory,
    });
    return data;
  } catch (error) {
    throw new Error(
      extractApiError(error, 'Could not generate an explanation from the medicine leaflet.')
    );
  }
}

/**
 * Compare two verified medicines via POST /api/compare.
 */
export async function compareMedicines({ documentIdA, documentIdB, language = 'en' }) {
  try {
    const { data } = await apiClient.post('/api/compare', {
      document_id_a: documentIdA,
      document_id_b: documentIdB,
      language,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not compare the selected medicines.'));
  }
}

/**
 * Translate an explanation via POST /api/translate.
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

/**
 * Fetch persisted conversation history from MongoDB via GET /api/history.
 */
export async function getChatHistory(documentId = null, conversationId = null) {
  try {
    const params = {};
    if (documentId) params.document_id = documentId;
    if (conversationId) params.conversation_id = conversationId;
    const { data } = await apiClient.get('/api/history', { params });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not load conversation history.'));
  }
}

/**
 * Clear conversation history via DELETE /api/history.
 */
export async function clearChatHistory(conversationId = null, documentId = null) {
  try {
    const params = {};
    if (conversationId) params.conversation_id = conversationId;
    if (documentId) params.document_id = documentId;
    const { data } = await apiClient.delete('/api/history', { params });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not clear conversation history.'));
  }
}

/**
 * List uploaded documents for the current anonymous visitor via GET /api/documents.
 */
export async function listDocuments() {
  try {
    const { data } = await apiClient.get('/api/documents', {
      params: { user_id: getAnonymousVisitorId() },
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not load uploaded documents.'));
  }
}

/**
 * Delete an uploaded document and its FAISS index/history via DELETE /api/documents/:id.
 */
export async function deleteDocument(documentId) {
  try {
    const { data } = await apiClient.delete(`/api/documents/${encodeURIComponent(documentId)}`, {
      params: { user_id: getAnonymousVisitorId() },
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not delete document.'));
  }
}

/**
 * Rebuild FAISS index from cached extracted text if Render ephemeral storage restarted.
 */
export async function restoreDocument({
  documentId,
  filename,
  extractedText,
  medicineIdentification = null,
}) {
  try {
    const { data } = await apiClient.post('/api/documents/restore', {
      document_id: documentId,
      filename,
      extracted_text: extractedText,
      medicine_identification: medicineIdentification,
      user_id: getAnonymousVisitorId(),
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not restore document index.'));
  }
}

/**
 * Automatically generate Medicine Overview & Quick Information Card via POST /api/medicine/summary.
 */
export async function getMedicineSummary({ documentId, language = 'en' }) {
  try {
    const { data } = await apiClient.post('/api/medicine/summary', {
      document_id: documentId,
      language,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not generate automatic medicine summary.'));
  }
}

/**
 * Automatically extract Important Precautions & Warnings via GET /api/documents/:id/warnings.
 */
export async function getDocumentWarnings({ documentId, language = 'en' }) {
  try {
    const { data } = await apiClient.get(`/api/documents/${encodeURIComponent(documentId)}/warnings`, {
      params: { language },
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not extract precautions and warnings.'));
  }
}

/**
 * Analyze user-described symptoms via POST /api/symptoms/analyze.
 */
export async function analyzeSymptoms({ symptoms, language = 'en', sessionId = null }) {
  try {
    const { data } = await apiClient.post('/api/symptoms/analyze', {
      symptoms,
      language,
      session_id: sessionId,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not analyze symptoms.'));
  }
}

/**
 * Continue an active symptom guidance session via POST /api/symptoms/follow-up.
 */
export async function followUpSymptoms({ sessionId, reply, language = 'en' }) {
  try {
    const { data } = await apiClient.post('/api/symptoms/follow-up', {
      session_id: sessionId,
      reply,
      language,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not send symptom follow-up.'));
  }
}

/**
 * Transcribe recorded audio via POST /api/transcribe (Gemini fallback for Web Speech API).
 */
export async function transcribeAudio({ audioBlob, language = 'en' }) {
  try {
    const formData = new FormData();
    const mimeType = audioBlob?.type || 'audio/webm';
    const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    formData.append('audio', audioBlob, `recording.${ext}`);
    formData.append('language', language);

    const { data } = await apiClient.post('/api/transcribe', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 45000,
    });
    return data;
  } catch (error) {
    throw new Error(extractApiError(error, 'Could not transcribe voice input.'));
  }
}

export default apiClient;
