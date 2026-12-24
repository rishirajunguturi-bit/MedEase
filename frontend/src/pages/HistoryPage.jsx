import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clock,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  MessageSquare,
  Pill,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { clearChatHistory, deleteDocument, getChatHistory } from '../services/api';
import { RECENT_DOCS_KEY } from '../utils/session';

export default function HistoryPage() {
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    let localDocs = [];
    try {
      const saved = localStorage.getItem(RECENT_DOCS_KEY);
      localDocs = saved ? JSON.parse(saved) : [];
      setDocs(localDocs);
    } catch {
      setDocs([]);
    }

    try {
      const docNameMap = Object.fromEntries(localDocs.map((d) => [d.id, d.name]));
      const docMedMap = Object.fromEntries(
        localDocs.map((d) => [
          d.id,
          d.medicineIdentification?.brand_name ||
            d.medicineIdentification?.medicine_name ||
            null,
        ])
      );

      // Load real conversations for the current browser's uploaded documents
      const allMsgs = [];
      for (const d of localDocs) {
        try {
          const hist = await getChatHistory(d.id);
          if (Array.isArray(hist?.messages)) {
            allMsgs.push(...hist.messages);
          }
        } catch {
          // Skip if backend temporarily unavailable for one doc
        }
      }

      const grouped = new Map();
      for (const m of allMsgs) {
        const cid = m.conversation_id || m.document_id;
        if (!grouped.has(cid)) {
          grouped.set(cid, {
            conversationId: cid,
            documentId: m.document_id,
            title: m.question,
            documentName: docNameMap[m.document_id] || 'Uploaded Medicine Document',
            medicineName: docMedMap[m.document_id] || null,
            lastActivity: m.created_at,
            messageCount: 1,
          });
        } else {
          const existing = grouped.get(cid);
          existing.messageCount += 1;
          existing.lastActivity = m.created_at || existing.lastActivity;
        }
      }

      const list = Array.from(grouped.values()).sort(
        (a, b) => new Date(b.lastActivity || 0) - new Date(a.lastActivity || 0)
      );
      setConversations(list);
    } catch (err) {
      setError(err.message || 'Could not load conversation history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeleteConversation = async (conv) => {
    setBusyId(conv.conversationId);
    try {
      await clearChatHistory(conv.conversationId, conv.documentId);
      setConversations((prev) => prev.filter((c) => c.conversationId !== conv.conversationId));
    } catch (err) {
      setError(err.message || 'Could not delete conversation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDocument = async (docId) => {
    setBusyId(docId);
    try {
      await deleteDocument(docId);
      const updated = docs.filter((d) => d.id !== docId);
      setDocs(updated);
      localStorage.setItem(RECENT_DOCS_KEY, JSON.stringify(updated));
      setConversations((prev) => prev.filter((c) => c.documentId !== docId));
    } catch (err) {
      setError(err.message || 'Could not delete document.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenConversation = (conv) => {
    try {
      sessionStorage.setItem(`medease_conv_${conv.documentId}`, conv.conversationId);
    } catch {
      // Ignore sessionStorage error
    }
    navigate(`/chat?doc=${encodeURIComponent(conv.documentId)}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              Chat History &amp; Document Management
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Manage your uploaded medicine leaflets and previous AI conversations from this browser.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <UploadCloud className="h-4 w-4" />
            Upload New Leaflet
          </Link>
        </div>

        {/* Anonymous Session Limitation Notice */}
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 flex items-start gap-2.5">
          <Info className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" />
          <span>
            <strong>Anonymous Session Storage:</strong> Because MedEase does not require login or
            accounts, your uploaded document list and conversation links are isolated to this browser
            session. Clearing browser data will remove local links, while deleting an item here
            permanently removes its stored file, vector index, and chat records from the server.
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            {error}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-2">
          {/* Previous Conversations */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                <MessageSquare className="h-5 w-5 text-teal-700" />
                Previous Conversations
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {conversations.length} session{conversations.length === 1 ? '' : 's'}
              </span>
            </div>

            {loading ? (
              <div className="flex items-center gap-2 py-8 justify-center text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                Loading conversations...
              </div>
            ) : conversations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">No conversation history yet</p>
                <p className="text-xs text-slate-500">
                  Upload a medicine leaflet and ask questions in Ask MedEase to see your sessions here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {conversations.map((conv) => (
                  <div
                    key={conv.conversationId}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {conv.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Pill className="h-3 w-3 text-teal-700" />
                            {conv.medicineName || conv.documentName}
                          </span>
                          <span>• {conv.messageCount} turn{conv.messageCount === 1 ? '' : 's'}</span>
                        </p>
                      </div>
                      {conv.lastActivity && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 shrink-0">
                          <Clock className="h-3 w-3" />
                          {new Date(conv.lastActivity).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenConversation(conv)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={busyId === conv.conversationId}
                        onClick={() => handleDeleteConversation(conv)}
                        aria-label={`Delete conversation ${conv.title}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Uploaded Documents */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                <FileText className="h-5 w-5 text-blue-600" />
                Uploaded Documents
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {docs.length} document{docs.length === 1 ? '' : 's'}
              </span>
            </div>

            {docs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700">No uploaded documents</p>
                <p className="text-xs text-slate-500">
                  Upload a PDF leaflet or medicine strip photo to inspect its summary, warnings, and Q&amp;A.
                </p>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Go to Medicine Analysis
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {docs.map((doc) => {
                  const identified =
                    doc.medicineIdentification?.brand_name ||
                    doc.medicineIdentification?.medicine_name;
                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{doc.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {doc.fileType} • {doc.uploadDate} • Status:{' '}
                            <span className="font-medium text-teal-700">
                              {doc.extractionStatus || 'completed'}
                            </span>
                          </p>
                          {identified && (
                            <p className="text-xs font-medium text-slate-700 mt-1">
                              Identified: {identified}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <Link
                          to={`/chat?doc=${encodeURIComponent(doc.id)}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          View Details
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === doc.id}
                          onClick={() => handleDeleteDocument(doc.id)}
                          aria-label={`Delete document ${doc.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
