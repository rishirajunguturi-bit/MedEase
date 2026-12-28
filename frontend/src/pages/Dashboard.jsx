import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  Eye,
  FileText,
  GitCompare,
  History,
  MessageSquarePlus,
  Pill,
  PlusCircle,
  Stethoscope,
  UploadCloud,
} from 'lucide-react';
import FileUpload from '../components/FileUpload';
import Footer from '../components/Footer';
import { useLanguage } from '../utils/i18n';
import { RECENT_DOCS_KEY } from '../utils/session';

export default function Dashboard() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const uploadSectionRef = useRef(null);

  const [recentDocs, setRecentDocs] = useState([]);
  const [lastResult, setLastResult] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(RECENT_DOCS_KEY);
      setRecentDocs(saved ? JSON.parse(saved) : []);
    } catch {
      setRecentDocs([]);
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
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-6 lg:px-8 space-y-4">
        {/* 1. Compact Welcome + Quick Actions Header */}
        <section className="rounded-2xl border border-mint-accent/60 border-l-4 border-l-forest bg-sage-container px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-white shadow-sm">
              <Pill className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-forest sm:text-2xl leading-tight">
                Welcome to MedEase
              </h1>
              <p className="text-xs text-ink-secondary">
                AI Medicine Leaflet Assistant — understand medicines and health information.
              </p>
            </div>
          </div>

          <div aria-label="Quick actions" className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={scrollToUpload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-forest-hover"
            >
              <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
              Upload Leaflet
            </button>
            <button
              type="button"
              onClick={scrollToUpload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sand-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-sm transition hover:border-plum hover:text-plum-ink"
            >
              <Camera className="h-3.5 w-3.5 text-plum" aria-hidden="true" />
              Scan Packaging
            </button>
            <Link
              to="/symptoms"
              className="inline-flex items-center gap-1.5 rounded-lg border border-sand-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-sm transition hover:border-info hover:text-info-ink"
            >
              <Stethoscope className="h-3.5 w-3.5 text-info" aria-hidden="true" />
              Symptoms
            </Link>
            <Link
              to={latestDoc ? `/chat?doc=${encodeURIComponent(latestDoc.id)}` : '/chat'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sand-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-sm transition hover:border-forest hover:text-forest-ink"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
              New Chat
            </Link>
          </div>
        </section>

        {/* 2. Quick Access Cards */}
        <section aria-label="MedEase features" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {quickAccessCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-xl border border-sand-border bg-surface p-3.5 shadow-sm flex flex-col justify-between gap-2.5 hover:border-mint-accent transition"
              >
                <div className="space-y-1.5">
                  <div className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${card.accent}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-xs font-bold text-ink">{card.title}</h2>
                  <p className="text-[11px] leading-snug text-ink-secondary line-clamp-2">{card.description}</p>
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
        <div ref={uploadSectionRef} className="grid gap-4 lg:grid-cols-12">
          {/* Upload Section */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-sand-border bg-surface p-4 shadow-sm space-y-3">
              <div>
                <h2 className="font-display text-base font-bold text-forest">
                  {t('uploadMedicine')}
                </h2>
                <p className="text-[11px] text-ink-subtle">{t('uploadSubtitle')}</p>
              </div>
              <FileUpload onAnalyze={handleUploadComplete} />
            </div>

            {/* Extraction Result Preview */}
            {lastResult && (
              <div className="rounded-xl border border-verified-border bg-surface p-4 shadow-sm space-y-3">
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

                <details className="group rounded-lg border border-sand-border bg-subtle/40 overflow-hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-ink hover:bg-subtle transition select-none">
                    <div className="flex items-center gap-2">
                      <ChevronDown
                        className="h-4 w-4 text-ink-subtle transition-transform duration-200 group-open:rotate-180"
                        aria-hidden="true"
                      />
                      <span>
                        View Extracted OCR Text ({lastResult.extractedText.length}{' '}
                        {t('pageNumber')})
                      </span>
                    </div>
                    <span className="text-[11px] font-normal text-ink-subtle">
                      Click to expand
                    </span>
                  </summary>
                  <div className="border-t border-sand-border/70 bg-surface p-3.5 space-y-3 max-h-64 overflow-y-auto">
                    {lastResult.extractedText.map((pageItem) => (
                      <div
                        key={pageItem.page}
                        className="rounded-lg border border-sand-border bg-subtle/60 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-ink">
                          <span>
                            {t('pageNumber')} {pageItem.page}
                          </span>
                          <span className="rounded bg-info-container px-2 py-0.5 text-[10px] font-semibold text-info-ink border border-info-border">
                            {pageItem.method}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-ink-secondary whitespace-pre-line">
                          {pageItem.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )}
          </div>

          {/* 3. Recent Activity Panel */}
          <div className="lg:col-span-5 space-y-4">
            {/* Recent Uploaded Leaflets & Identified Medicines */}
            <div className="rounded-xl border border-sand-border bg-surface p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-forest">
                    {t('recentDocuments')}
                  </h2>
                  <p className="text-[11px] text-ink-subtle">{t('recentDocsSubtitle')}</p>
                </div>
                <Link to="/history" className="shrink-0 whitespace-nowrap text-xs font-semibold text-forest hover:underline">
                  Manage all
                </Link>
              </div>

              {recentDocs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-sand-border bg-subtle/50 p-5 text-center text-xs text-ink-subtle">
                  {t('noDocsUploaded')}
                </div>
              ) : (
                <div
                  data-lenis-prevent
                  className="space-y-2 max-h-56 overflow-y-auto overscroll-contain pr-1"
                >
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
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
