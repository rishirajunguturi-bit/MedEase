import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  GitCompare,
  History,
  MessageSquarePlus,
  Pill,
  PlusCircle,
  Server,
  Stethoscope,
  UploadCloud,
} from 'lucide-react';
import FileUpload from '../components/FileUpload';
import Footer from '../components/Footer';
import { getBackendHealth, getChatHistory } from '../services/api';
import { useLanguage } from '../utils/i18n';
import { getSymptomSessionSummaries, RECENT_DOCS_KEY } from '../utils/session';

export default function Dashboard() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const uploadSectionRef = useRef(null);

  const [recentDocs, setRecentDocs] = useState([]);
  const [recentChats, setRecentChats] = useState([]);
  const [recentSymptoms, setRecentSymptoms] = useState([]);
  const [backendOnline, setBackendOnline] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  useEffect(() => {
    let localDocs = [];
    try {
      const saved = localStorage.getItem(RECENT_DOCS_KEY);
      localDocs = saved ? JSON.parse(saved) : [];
      setRecentDocs(localDocs);
    } catch {
      setRecentDocs([]);
    }

    setRecentSymptoms(getSymptomSessionSummaries());

    getBackendHealth()
      .then(() => setBackendOnline(true))
      .catch(() => setBackendOnline(false));

    // Fetch recent AI conversations for local documents
    if (localDocs.length > 0) {
      Promise.all(
        localDocs.slice(0, 5).map((d) =>
          getChatHistory(d.id)
            .then((res) => res?.messages || [])
            .catch(() => [])
        )
      ).then((results) => {
        const flat = results.flat();
        const seen = new Set();
        const unique = [];
        for (const m of flat.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))) {
          const cid = m.conversation_id || m.document_id;
          if (!seen.has(cid)) {
            seen.add(cid);
            unique.push(m);
          }
        }
        setRecentChats(unique.slice(0, 4));
      });
    }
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
    localStorage.setItem(RECENT_DOCS_KEY, JSON.stringify(updated));
    setLastResult(newDoc);
  };

  const scrollToUpload = () => {
    uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const latestDoc = recentDocs[0] || null;

  const quickAccessCards = [
    {
      title: 'Medicine Leaflet Analysis',
      description: 'Upload a PDF leaflet or strip photo for OCR, summary, and Q&A.',
      icon: UploadCloud,
      accent: 'bg-teal-50 text-teal-700',
      actionLabel: 'Analyze Leaflet',
      onClick: scrollToUpload,
    },
    {
      title: 'AI Symptom Guidance',
      description: 'Describe symptoms for general educational guidance and warning signs.',
      icon: Stethoscope,
      accent: 'bg-blue-50 text-blue-700',
      actionLabel: 'Check Symptoms',
      to: '/symptoms',
    },
    {
      title: 'Medicine Information',
      description: latestDoc
        ? `Open overview & precautions for ${latestDoc.medicineIdentification?.brand_name || latestDoc.name}.`
        : 'Upload a document first to view its Medicine Overview & Quick Card.',
      icon: Pill,
      accent: 'bg-emerald-50 text-emerald-700',
      actionLabel: latestDoc ? 'View Medicine' : 'Upload First',
      to: latestDoc ? `/chat?doc=${encodeURIComponent(latestDoc.id)}` : null,
      onClick: latestDoc ? null : scrollToUpload,
    },
    {
      title: 'Medicine Comparison',
      description: 'Compare two verified medicines side-by-side across ingredients and warnings.',
      icon: GitCompare,
      accent: 'bg-indigo-50 text-indigo-700',
      actionLabel: 'Compare Medicines',
      to: '/compare',
    },
    {
      title: 'Previous Conversations',
      description: 'Reopen past medicine Q&A sessions or manage uploaded documents.',
      icon: History,
      accent: 'bg-amber-50 text-amber-700',
      actionLabel: 'Open History',
      to: '/history',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/60">
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* 1. Welcome Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              Welcome to MedEase
            </h1>
            <p className="text-sm text-slate-600 sm:text-base">
              Your intelligent companion for understanding medicines and health information.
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
            <Server className="h-3.5 w-3.5" aria-hidden="true" />
            {backendOnline === true
              ? t('backendConnected')
              : backendOnline === false
              ? t('backendOffline')
              : t('checkingBackend')}
          </div>
        </section>

        {/* 4. Quick Actions Bar */}
        <section aria-label="Quick actions" className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={scrollToUpload}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            Upload New Leaflet
          </button>
          <button
            type="button"
            onClick={scrollToUpload}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:border-teal-300 hover:text-teal-800"
          >
            <Camera className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Scan Medicine Packaging
          </button>
          <Link
            to="/symptoms"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:border-blue-300 hover:text-blue-800"
          >
            <Stethoscope className="h-4 w-4 text-blue-600" aria-hidden="true" />
            Start Symptom Guidance
          </Link>
          <Link
            to={latestDoc ? `/chat?doc=${encodeURIComponent(latestDoc.id)}` : '/chat'}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:border-teal-300 hover:text-teal-800"
          >
            <MessageSquarePlus className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Start New Conversation
          </Link>
        </section>

        {/* 2. Quick Access Cards */}
        <section aria-label="MedEase features" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {quickAccessCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-teal-200 transition"
              >
                <div className="space-y-2.5">
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${card.accent}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-sm font-bold text-slate-900">{card.title}</h2>
                  <p className="text-xs leading-relaxed text-slate-600">{card.description}</p>
                </div>

                {card.to ? (
                  <Link
                    to={card.to}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
                  >
                    {card.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={card.onClick}
                    className="inline-flex items-center gap-1.5 text-left text-xs font-semibold text-teal-700 hover:text-teal-800"
                  >
                    {card.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </section>

        {/* Main Workspace Grid */}
        <div ref={uploadSectionRef} className="grid gap-8 lg:grid-cols-12">
          {/* Upload Section */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {t('uploadMedicine')}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{t('uploadSubtitle')}</p>
              </div>
              <FileUpload onAnalyze={handleUploadComplete} />
            </div>

            {/* Extraction Result Preview */}
            {lastResult && (
              <div className="rounded-xl border border-teal-200 bg-white p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-teal-800">
                    <CheckCircle2 className="h-5 w-5 text-teal-600" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {lastResult.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {t('uploadSuccessful')} • {lastResult.totalPages} {t('pageNumber')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/chat?doc=${encodeURIComponent(lastResult.id)}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Medicine Analysis &amp; Chat
                  </button>
                </div>

                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                  {lastResult.extractedText.map((pageItem) => (
                    <div
                      key={pageItem.page}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span>
                          {t('pageNumber')} {pageItem.page}
                        </span>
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

          {/* 3. Recent Activity Panel */}
          <div className="lg:col-span-5 space-y-6">
            {/* Recent Uploaded Leaflets & Identified Medicines */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {t('recentDocuments')}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{t('recentDocsSubtitle')}</p>
                </div>
                <Link to="/history" className="text-xs font-semibold text-teal-700 hover:underline">
                  Manage all
                </Link>
              </div>

              {recentDocs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  {t('noDocsUploaded')}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {recentDocs.map((doc) => {
                    const medName =
                      doc.medicineIdentification?.brand_name ||
                      doc.medicineIdentification?.medicine_name;
                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{doc.name}</p>
                          <p className="text-xs text-slate-500">
                            {doc.fileType} • {doc.uploadDate}
                            {medName ? ` • ${medName}` : ''}
                          </p>
                        </div>
                        <Link
                          to={`/chat?doc=${encodeURIComponent(doc.id)}`}
                          className="shrink-0 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          Open
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent AI Conversations & Symptom Sessions */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
                Recent AI &amp; Symptom Activity
              </h2>

              {recentChats.length === 0 && recentSymptoms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No recent AI conversations or symptom guidance sessions yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentChats.map((c) => (
                    <Link
                      key={c.conversation_id || c.message_id}
                      to={`/chat?doc=${encodeURIComponent(c.document_id)}`}
                      className="block rounded-lg border border-slate-200 bg-slate-50/70 p-3 hover:border-teal-300 transition"
                    >
                      <p className="truncate text-xs font-semibold text-slate-900">{c.question}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Medicine Q&amp;A • {new Date(c.created_at).toLocaleDateString()}
                      </p>
                    </Link>
                  ))}
                  {recentSymptoms.map((s) => (
                    <Link
                      key={s.sessionId}
                      to="/symptoms"
                      className="block rounded-lg border border-blue-100 bg-blue-50/40 p-3 hover:border-blue-300 transition"
                    >
                      <p className="truncate text-xs font-semibold text-slate-900">{s.summary}</p>
                      <p className="text-[11px] text-blue-700 mt-0.5">
                        Symptom Guidance • {s.updatedAt}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
