import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Eye, FileText, Globe2, Layers, Server } from 'lucide-react';
import FileUpload from '../components/FileUpload';
import Footer from '../components/Footer';
import { getBackendHealth } from '../services/api';

const STORAGE_KEY = 'medicine_simplifier_recent_docs';

export default function Dashboard() {
  const navigate = useNavigate();
  const [recentDocs, setRecentDocs] = useState([]);
  const [backendOnline, setBackendOnline] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setRecentDocs(JSON.parse(saved));
      }
    } catch {
      setRecentDocs([]);
    }

    getBackendHealth()
      .then(() => setBackendOnline(true))
      .catch(() => setBackendOnline(false));
  }, []);

  const handleUploadComplete = (apiResponse) => {
    const newDoc = {
      id: apiResponse.document_id,
      name: apiResponse.filename,
      fileType: apiResponse.file_type.toUpperCase(),
      totalPages: apiResponse.total_pages,
      extractionStatus: apiResponse.extraction_status,
      extractedText: apiResponse.extracted_text || [],
      medicineIdentification: apiResponse.medicine_identification || null,
      uploadDate: new Date().toLocaleDateString(),
    };

    const updated = [newDoc, ...recentDocs.filter((d) => d.id !== newDoc.id)].slice(0, 10);
    setRecentDocs(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setLastResult(newDoc);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/60">
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Dashboard Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              Your Medicine Workspace
            </h1>
            <p className="text-sm text-slate-600 sm:text-base">
              Upload a medicine leaflet to understand its information better.
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              backendOnline === true
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : backendOnline === false
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            {backendOnline === true
              ? 'FastAPI Backend Connected'
              : backendOnline === false
              ? 'Backend Offline (Start port 8000)'
              : 'Checking Backend...'}
          </div>
        </div>

        {/* Quick Information Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Documents</p>
              <p className="font-display text-xl font-bold text-slate-900">{recentDocs.length}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Recent Activity</p>
              <p className="font-display text-sm font-bold text-slate-900">
                {recentDocs[0] ? `Last: ${recentDocs[0].uploadDate}` : 'No uploads yet'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Globe2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Supported Languages</p>
              <p className="font-display text-sm font-bold text-slate-900">
                English, Telugu, Hindi, Tamil, Kannada
              </p>
            </div>
          </div>
        </div>

        {/* Main Workspace Grid */}
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Upload Section */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Upload Medicine Leaflet
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Files are uploaded to FastAPI for PyMuPDF text extraction and EasyOCR processing.
                </p>
              </div>
              <FileUpload onAnalyze={handleUploadComplete} />
            </div>

            {/* Extraction Result Preview */}
            {lastResult && (
              <div className="rounded-xl border border-teal-200 bg-white p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-teal-800">
                    <CheckCircle2 className="h-5 w-5 text-teal-600" />
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {lastResult.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {lastResult.totalPages} page(s) • Status: {lastResult.extractionStatus}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/chat?doc=${encodeURIComponent(lastResult.id)}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Open Document Preview
                  </button>
                </div>

                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {lastResult.extractedText.map((pageItem) => (
                    <div
                      key={pageItem.page}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span>Page {pageItem.page}</span>
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700 border border-blue-100">
                          {pageItem.method}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                        {pageItem.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Recent Documents Section */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 h-fit">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Recent Documents</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Temporary frontend document history stored in browser localStorage.
              </p>
            </div>

            {recentDocs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                No documents uploaded yet. Select a leaflet on the left and click &ldquo;Analyze
                Leaflet&rdquo; to extract its text.
              </div>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {recentDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-teal-200"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 border border-slate-200">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{doc.name}</p>
                        <p className="text-xs text-slate-500">
                          {doc.fileType} • {doc.totalPages ? `${doc.totalPages}p • ` : ''}
                          {doc.uploadDate}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/chat?doc=${encodeURIComponent(doc.id)}`)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
