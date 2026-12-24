import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  HeartHandshake,
  Languages,
  Pill,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Footer from '../components/Footer';

const PILLARS = [
  {
    icon: Sparkles,
    accent: 'bg-forest-container text-forest',
    title: 'Plain-Language Clarity',
    description:
      'Dense package inserts are translated into calm, everyday explanations so patients can understand uses, precautions, and side effects without medical jargon.',
  },
  {
    icon: BookOpenCheck,
    accent: 'bg-info-container text-info',
    title: 'Strict Source Grounding',
    description:
      'Every answer points back to the exact page and section of your uploaded leaflet—or clearly marks verified external references like OpenFDA/DailyMed.',
  },
  {
    icon: ShieldCheck,
    accent: 'bg-terracotta-container text-terracotta',
    title: 'Safety-First Guardrails',
    description:
      'MedEase never diagnoses illnesses, prescribes treatments, or replaces your doctor or pharmacist. Urgent symptoms always display clear escalation reminders.',
  },
  {
    icon: Languages,
    accent: 'bg-indigoBrand-container text-indigoBrand',
    title: 'Multilingual Accessibility',
    description:
      'Designed for diverse communities with support across English, हिन्दी, తెలుగు, தமிழ், and ಕನ್ನಡ—including voice input and read-aloud audio.',
  },
];

export default function AboutUsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-linen text-ink">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        <div className="space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>

          <section className="rounded-3xl border border-verified-border/80 bg-gradient-to-br from-surface via-sage-container/85 to-mint-tint/70 p-7 sm:p-10 shadow-sm space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-verified-border bg-forest-container px-3 py-1 text-xs font-semibold text-forest-ink">
              <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
              About MedEase
            </span>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl max-w-2xl">
              Making medicine information calm, clear, and accessible for everyone.
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              Tiny folded leaflets and complex clinical wording make it hard for patients and
              caregivers to find essential safety details quickly. MedEase combines document-isolated
              retrieval (RAG), OCR, and multilingual AI to turn fine print into understandable,
              source-cited guidance.
            </p>
          </section>
        </div>

        <section className="space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-widest text-sage">Our Principles</p>
            <h2 className="font-display text-2xl font-bold text-ink">
              Built around patient confidence
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {PILLARS.map(({ icon: Icon, accent, title, description }) => (
              <div
                key={title}
                className="rounded-2xl border border-sand-border bg-surface p-6 shadow-sm space-y-3"
              >
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base font-bold text-ink">{title}</h3>
                <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl bg-forest p-7 sm:p-9 text-white shadow-md flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5 max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-mint-tint">
              <Pill className="h-3.5 w-3.5" aria-hidden="true" />
              Ready to try it?
            </span>
            <h2 className="font-display text-2xl font-bold">
              Upload a leaflet and ask in your own language.
            </h2>
          </div>

          <Link
            to="/dashboard"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-linen px-5 py-3 text-sm font-bold text-forest transition hover:bg-surface"
          >
            Open Dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      </div>

      <Footer />
    </div>
  );
}
