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
      accent: 'bg-info-container text-info',
      actionLabel: 'Analyze Leaflet',
      onClick: scrollToUpload,
    },
    {
      title: 'AI Symptom Guidance',
      description: 'Describe symptoms for general educational guidance and warning signs.',
      icon: Stethoscope,
      accent: 'bg-indigoBrand-container text-indigoBrand',
      actionLabel: 'Check Symptoms',
      to: '/symptoms',
    },
    {
      title: 'Medicine Information',
      description: latestDoc
        ? `Open overview & precautions for ${latestDoc.medicineIdentification?.brand_name || latestDoc.name}.`
        : 'Upload a document first to view its Medicine Overview & Quick Card.',
      icon: Pill,
      accent: 'bg-forest-container text-forest',
      actionLabel: latestDoc ? 'View Medicine' : 'Upload First',
      to: latestDoc ? `/chat?doc=${encodeURIComponent(latestDoc.id)}` : null,
      onClick: latestDoc ? null : scrollToUpload,
    },
    {
      title: 'Medicine Comparison',
      description: 'Compare two verified medicines side-by-side across ingredients and warnings.',
      icon: GitCompare,
      accent: 'bg-plum-container text-plum',
      actionLabel: 'Compare Medicines',
      to: '/compare',
    },
    {
      title: 'Previous Conversations',
      description: 'Reopen past medicine Q&A sessions or manage uploaded documents.',
      icon: History,
      accent: 'bg-terracotta-container text-terracotta',
      actionLabel: 'Open History',
      to: '/history',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-linen">
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* 1. Welcome Section */}
        <section className="rounded-2xl border border-mint-accent/60 border-l-4 border-l-forest bg-sage-container p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-forest text-white shadow-sm">
              <Pill className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 rounded-full bg-forest-container border border-mint-accent/60 px-2.5 py-0.5 text-[11px] font-semibold text-forest-ink">
                <span className="h-1.5 w-1.5 rounded-full bg-mint-accent" aria-hidden="true" />
                AI Medicine Leaflet Assistant
              </div>
              <h1 className="font-display text-2xl font-bold text-forest sm:text-3xl">
                Welcome to MedEase
              </h1>
              <p className="text-sm text-ink-secondary sm:text-base">
                Your intelligent companion for understanding medicines and health information.
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              backendOnline === true
                ? 'border-verified-border bg-verified-container text-verified-ink'
                : backendOnline === false
                ? 'border-danger/30 bg-danger-container text-danger-ink'
                : 'border-sand-border bg-surface text-ink-secondary'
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
            className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-forest-hover"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            Upload New Leaflet
          </button>
          <button
            type="button"
            onClick={scrollToUpload}
            className="inline-flex items-center gap-2 rounded-xl border border-sand-border bg-surface px-4 py-2.5 text-xs font-semibold text-ink shadow-sm transition hover:border-plum hover:text-plum-ink"
          >
            <Camera className="h-4 w-4 text-plum" aria-hidden="true" />
            Scan Medicine Packaging
          </button>
          <Link
            to="/symptoms"
            className="inline-flex items-center gap-2 rounded-xl border border-sand-border bg-surface px-4 py-2.5 text-xs font-semibold text-ink shadow-sm transition hover:border-info hover:text-info-ink"
          >
            <Stethoscope className="h-4 w-4 text-info" aria-hidden="true" />
            Start Symptom Guidance
          </Link>
          <Link
            to={latestDoc ? `/chat?doc=${encodeURIComponent(latestDoc.id)}` : '/chat'}
            className="inline-flex items-center gap-2 rounded-xl border border-sand-border bg-surface px-4 py-2.5 text-xs font-semibold text-ink shadow-sm transition hover:border-forest hover:text-forest-ink"
          >
            <MessageSquarePlus className="h-4 w-4 text-forest" aria-hidden="true" />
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
                className="rounded-xl border border-sand-border bg-surface p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-mint-accent transition"
              >
                <div className="space-y-2.5">
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${card.accent}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-sm font-bold text-ink">{card.title}</h2>
                  <p className="text-xs leading-relaxed text-ink-secondary">{card.description}</p>
                </div>

                {card.to ? (
                  <Link
                    to={card.to}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:text-forest-hover"
                  >
                    {card.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={card.onClick}
                    className="inline-flex items-center gap-1.5 text-left text-xs font-semibold text-forest hover:text-forest-hover"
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
            <div className="rounded-xl border border-sand-border bg-surface p-6 shadow-sm space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-forest">
                  {t('uploadMedicine')}
                </h2>
                <p className="text-xs text-ink-subtle mt-0.5">{t('uploadSubtitle')}</p>
              </div>
              <FileUpload onAnalyze={handleUploadComplete} />
            </div>

            {/* Extraction Result Preview */}
            {lastResult && (
              <div className="rounded-xl border border-verified-border bg-surface p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand-border/70 pb-3">
                  <div className="flex items-center gap-2 text-forest-ink">
                    <CheckCircle2 className="h-5 w-5 text-verified" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-base font-bold text-ink">
                        {lastResult.name}
                      </h3>
                      <p className="text-xs text-ink-subtle">
                        {t('uploadSuccessful')} • {lastResult.totalPages} {t('pageNumber')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/chat?doc=${encodeURIComponent(lastResult.id)}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-forest-hover"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Medicine Analysis &amp; Chat
                  </button>
                </div>

                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                  {lastResult.extractedText.map((pageItem) => (
                    <div
                      key={pageItem.page}
                      className="rounded-lg border border-sand-border bg-subtle/60 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-ink">
                        <span>
                          {t('pageNumber')} {pageItem.page}
                        </span>
                        <span className="rounded bg-info-container px-2 py-0.5 text-info-ink border border-info-border">
                          {pageItem.method}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary whitespace-pre-line">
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
            <div className="rounded-xl border border-sand-border bg-surface p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-forest">
                    {t('recentDocuments')}
                  </h2>
                  <p className="text-xs text-ink-subtle mt-0.5">{t('recentDocsSubtitle')}</p>
                </div>
                <Link to="/history" className="text-xs font-semibold text-forest hover:underline">
                  Manage all
                </Link>
              </div>

              {recentDocs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-sand-border bg-subtle/50 p-6 text-center text-xs text-ink-subtle">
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
                        className="flex items-center justify-between gap-3 rounded-xl border border-sand-border bg-subtle/50 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{doc.name}</p>
                          <p className="text-xs text-ink-subtle">
                            {doc.fileType} • {doc.uploadDate}
                            {medName ? ` • ${medName}` : ''}
                          </p>
                        </div>
                        <Link
                          to={`/chat?doc=${encodeURIComponent(doc.id)}`}
                          className="shrink-0 rounded-lg bg-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-hover"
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
            <div className="rounded-xl border border-sand-border bg-surface p-6 shadow-sm space-y-4">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <Activity className="h-4 w-4 text-terracotta" aria-hidden="true" />
                Recent AI &amp; Symptom Activity
              </h2>

              {recentChats.length === 0 && recentSymptoms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-sand-border bg-subtle/50 p-6 text-center text-xs text-ink-subtle">
                  No recent AI conversations or symptom guidance sessions yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentChats.map((c) => (
                    <Link
                      key={c.conversation_id || c.message_id}
                      to={`/chat?doc=${encodeURIComponent(c.document_id)}`}
                      className="block rounded-lg border border-sand-border bg-subtle/50 p-3 hover:border-forest transition"
                    >
                      <p className="truncate text-xs font-semibold text-ink">{c.question}</p>
                      <p className="text-[11px] text-ink-subtle mt-0.5 flex items-center gap-1">
                        <Clock className="h-3 w-3 text-terracotta" aria-hidden="true" />
                        Medicine Q&amp;A • {new Date(c.created_at).toLocaleDateString()}
                      </p>
                    </Link>
                  ))}
                  {recentSymptoms.map((s) => (
                    <Link
                      key={s.sessionId}
                      to="/symptoms"
                      className="block rounded-lg border border-info-border bg-info-container/40 p-3 hover:border-info transition"
                    >
                      <p className="truncate text-xs font-semibold text-ink">{s.summary}</p>
                      <p className="text-[11px] text-info-ink mt-0.5">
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
