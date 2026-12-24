import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Database,
  FileText,
  Lock,
  Mic,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import Footer from '../components/Footer';

const SECTIONS = [
  {
    icon: FileText,
    accent: 'bg-forest-container text-forest',
    title: '1. Documents & Images You Upload',
    body: 'When you upload a medicine leaflet (PDF) or packaging photo (JPG/PNG), MedEase extracts its text using PyMuPDF and EasyOCR solely to generate summaries, precaution highlights, and source-grounded answers for your session. Each document is isolated in its own vector index.',
  },
  {
    icon: Database,
    accent: 'bg-info-container text-info',
    title: '2. Anonymous Sessions & Storage',
    body: 'MedEase does not require user accounts, emails, or passwords. Your workspace links uploaded documents and conversation history to an anonymous, browser-scoped visitor ID stored in localStorage. Clearing your browser storage removes those local links.',
  },
  {
    icon: ShieldCheck,
    accent: 'bg-indigoBrand-container text-indigoBrand',
    title: '3. AI Processing & External Sources',
    body: 'Extracted text excerpts and your questions may be sent to the Google Gemini API to generate plain-language explanations and translations. When your uploaded leaflet does not cover a question, MedEase may query public OpenFDA/DailyMed labels as a cited external reference.',
  },
  {
    icon: Mic,
    accent: 'bg-plum-container text-plum',
    title: '4. Voice Input & Microphone',
    body: 'Voice input is only active while you click the microphone button. When your browser uses the fallback recorder, short audio clips are sent to the backend solely for transcription and are not permanently stored after returning the text.',
  },
  {
    icon: Trash2,
    accent: 'bg-terracotta-container text-terracotta',
    title: '5. Your Control & Deletion',
    body: 'You can clear any conversation at any time from Ask MedEase or permanently delete an uploaded document, its vector index, and its chat history from the Chat History page.',
  },
  {
    icon: Lock,
    accent: 'bg-verified-container text-verified',
    title: '6. Educational Use Only',
    body: 'MedEase is designed for educational leaflet simplification only. It does not diagnose medical conditions, prescribe medicines, or replace advice from a qualified doctor or pharmacist. Do not upload sensitive personal identity documents.',
  },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-linen text-ink">
      <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>

          <div className="rounded-3xl border border-verified-border/80 bg-gradient-to-br from-surface via-sage-container/80 to-mint-tint/60 p-7 sm:p-9 shadow-sm space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-verified-border bg-forest-container px-3 py-1 text-xs font-semibold text-forest-ink">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Privacy &amp; Data Handling
            </span>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Privacy Policy
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
              Your trust and safety matter. Here is a plain-language overview of how MedEase
              handles uploaded leaflets, chat history, voice input, and external references.
            </p>
            <p className="text-xs font-medium text-ink-subtle">Last updated: December 2026</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {SECTIONS.map(({ icon: Icon, accent, title, body }) => (
            <article
              key={title}
              className="rounded-2xl border border-sand-border bg-surface p-6 shadow-sm space-y-3"
            >
              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-display text-base font-bold text-ink">{title}</h2>
              <p className="text-xs leading-relaxed text-ink-secondary">{body}</p>
            </article>
          ))}
        </div>

        <div className="rounded-2xl border border-sand-border bg-surface p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-sm font-bold text-ink">
              Want to manage or remove your data?
            </h2>
            <p className="text-xs text-ink-secondary">
              Visit Chat History to review or delete uploaded leaflets and conversations anytime.
            </p>
          </div>
          <Link
            to="/history"
            className="inline-flex items-center rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-white transition hover:bg-forest-hover"
          >
            Open Chat History
          </Link>
        </div>
      </div>

      <Footer />
    </div>
  );
}
