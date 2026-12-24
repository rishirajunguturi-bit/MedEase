import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  FileSearch,
  FileText,
  GitCompare,
  Languages,
  Pill,
  ScanText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UploadCloud,
} from 'lucide-react';
import heroLeafletImg from '../assets/hero-leaflet.jpg';
import Footer from '../components/Footer';
import { useLanguage } from '../utils/i18n';

const LANGUAGE_PREVIEWS = [
  { code: 'EN', name: 'English', sample: 'Take with a full glass of water after food.' },
  { code: 'HI', name: 'हिन्दी', sample: 'भोजन के बाद एक गिलास पानी के साथ लें।' },
  { code: 'TE', name: 'తెలుగు', sample: 'భోజనం తర్వాత ఒక గ్లాసు నీటితో తీసుకోండి.' },
  { code: 'TA', name: 'தமிழ்', sample: 'உணவுக்குப் பிறகு ஒரு கிளாஸ் தண்ணீருடன் எடுத்துக் கொள்ளுங்கள்.' },
  { code: 'KN', name: 'ಕನ್ನಡ', sample: 'ಊಟದ ನಂತರ ಒಂದು ಗ್ಲಾಸ್ ನೀರಿನೊಂದಿಗೆ ತೆಗೆದುಕೊಳ್ಳಿ.' },
];

export default function Home() {
  const { t } = useLanguage();
  const [activeLangCode, setActiveLangCode] = useState('EN');

  const activeLang =
    LANGUAGE_PREVIEWS.find((lang) => lang.code === activeLangCode) || LANGUAGE_PREVIEWS[0];

  const steps = [
    {
      number: '01',
      title: t('step1Title'),
      description: t('step1Desc'),
      icon: UploadCloud,
      meta: 'PDF • JPG • PNG',
      badgeClass: 'bg-forest text-white',
      ringClass: 'border-verified-border bg-forest-container/40',
    },
    {
      number: '02',
      title: t('step2Title'),
      description: t('step2Desc'),
      icon: ScanText,
      meta: 'OCR + Structured RAG',
      badgeClass: 'bg-sage text-white',
      ringClass: 'border-verified-border bg-sage-container',
    },
    {
      number: '03',
      title: t('step3Title'),
      description: t('step3Desc'),
      icon: BookOpenCheck,
      meta: 'Plain Language + Citations',
      badgeClass: 'bg-verified text-white',
      ringClass: 'border-verified-border bg-verified-container/60',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-linen text-ink">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-14 sm:space-y-16">
        {/* ============================================================
            HERO — Asymmetric Editorial Split + Illustration
            ============================================================ */}
        <section className="relative overflow-hidden rounded-3xl border border-verified-border/80 bg-gradient-to-br from-surface via-sage-container/90 to-mint-tint/75 shadow-sm">
          {/* Subtle soft sage glow on the right matching the MedEase palette */}
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-mint-tint/80 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-forest-container/90 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-12 lg:gap-10 lg:p-12">
            {/* Left Copy Column */}
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-verified-border bg-forest-container px-3.5 py-1.5 text-xs font-semibold text-forest-ink">
                <span className="h-2 w-2 rounded-full bg-forest" aria-hidden="true" />
                {t('heroBadge')}
              </div>

              <div className="space-y-4">
                <h1 className="font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-ink sm:text-4xl lg:text-5xl">
                  Understand Your Medicines{' '}
                  <span className="relative inline-block text-forest">
                    Simply.
                    <svg
                      className="absolute -bottom-1.5 left-0 w-full text-mint-accent"
                      viewBox="0 0 220 12"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M2 9C56 2.5 144 1.5 218 7.5"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base">
                  {t('heroSubtitle')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/dashboard"
                  className="group inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-forest-hover hover:shadow-md"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  {t('simplifyCta')}
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-sand-border bg-linen px-5 py-3 text-sm font-semibold text-ink transition hover:border-mint-accent hover:bg-subtle"
                >
                  {t('howItWorks')}
                </a>
              </div>

              {/* Compact Trust Strip */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-sand-border/80 pt-5 text-xs font-medium text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-verified" aria-hidden="true" />
                  Strict page citations
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Languages className="h-4 w-4 text-indigoBrand" aria-hidden="true" />
                  5 Indian languages
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileSearch className="h-4 w-4 text-info" aria-hidden="true" />
                  Educational only
                </span>
              </div>
            </div>

            {/* Right Illustration Column */}
            <div className="relative lg:col-span-6">
              <div className="relative overflow-hidden rounded-2xl border border-sand-border bg-linen shadow-md">
                <img
                  src={heroLeafletImg}
                  alt="MedEase medication guide leaflet illustration with magnifying glass and botanical leaves"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            BENTO GRID — Built for Clarity and Patient Safety
            ============================================================ */}
        <section id="features" className="space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-widest text-sage">
                Thoughtfully Designed
              </p>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                {t('featuresHeading')}
              </h2>
              <p className="max-w-2xl text-sm text-ink-secondary">{t('featuresSubheading')}</p>
            </div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest transition hover:text-forest-hover"
            >
              Explore workspace
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-6">
            {/* Tile 1 (Large Forest Hero Tile): Simple Explanations */}
            <div className="relative overflow-hidden rounded-2xl border border-forest bg-forest p-6 text-white shadow-sm md:col-span-4 sm:p-7">
              <div
                className="pointer-events-none absolute inset-0 bg-forest-dots opacity-80"
                aria-hidden="true"
              />
              <div className="relative flex h-full flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-mint-tint/20 text-mint-tint ring-1 ring-mint-tint/30">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-xl font-bold">{t('feat1Title')}</h3>
                  <p className="max-w-lg text-sm leading-relaxed text-forest-container">
                    {t('feat1Desc')}
                  </p>
                </div>

                {/* Mini Jargon -> Plain Converter Chips */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 text-xs backdrop-blur-sm ring-1 ring-white/15">
                    <span className="truncate font-mono text-forest-container">Antipyretic</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-mint-accent" aria-hidden="true" />
                    <span className="shrink-0 font-semibold text-white">Lowers fever</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 text-xs backdrop-blur-sm ring-1 ring-white/15">
                    <span className="truncate font-mono text-forest-container">Analgesic</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-mint-accent" aria-hidden="true" />
                    <span className="shrink-0 font-semibold text-white">Relieves pain</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tile 2 (Terracotta): Important Warnings */}
            <div className="flex flex-col justify-between gap-5 rounded-2xl border border-terracotta-border bg-terracotta-container p-6 shadow-sm transition hover:shadow-md md:col-span-2">
              <div className="space-y-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-terracotta shadow-sm">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-bold text-terracotta-ink">
                  {t('feat2Title')}
                </h3>
                <p className="text-xs leading-relaxed text-terracotta-ink/90">
                  {t('feat2Desc')}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Interactions', 'Allergies', 'Precautions'].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-terracotta-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-terracotta-ink"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Tile 3 (Info Blue): Source References */}
            <div className="flex flex-col justify-between gap-5 rounded-2xl border border-info-border bg-info-container p-6 shadow-sm transition hover:shadow-md md:col-span-2">
              <div className="space-y-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-info shadow-sm">
                  <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-bold text-info-ink">
                  {t('feat3Title')}
                </h3>
                <p className="text-xs leading-relaxed text-info-ink/90">{t('feat3Desc')}</p>
              </div>
              <div className="rounded-xl border border-info-border bg-surface px-3.5 py-2.5 text-[11px]">
                <p className="font-bold text-info-ink">Section 4.4 · Page 2</p>
                <p className="mt-0.5 text-ink-subtle">Original leaflet excerpt attached</p>
              </div>
            </div>

            {/* Tile 4 (Large Indigo): Interactive Multilingual Support */}
            <div className="flex flex-col justify-between gap-5 rounded-2xl border border-indigoBrand-border bg-indigoBrand-container p-6 shadow-sm transition hover:shadow-md md:col-span-4 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2.5 max-w-md">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-indigoBrand shadow-sm">
                    <Languages className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-indigoBrand-ink">
                    {t('feat4Title')}
                  </h3>
                  <p className="text-sm leading-relaxed text-indigoBrand-ink/85">
                    {t('feat4Desc')}
                  </p>
                </div>

                {/* Live Language Switcher */}
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGE_PREVIEWS.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setActiveLangCode(lang.code)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        activeLangCode === lang.code
                          ? 'bg-indigoBrand text-white shadow-sm'
                          : 'border border-indigoBrand-border bg-surface text-indigoBrand-ink hover:bg-white'
                      }`}
                    >
                      {lang.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-indigoBrand-border bg-surface px-4 py-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigoBrand">
                  {activeLang.name} Preview
                </p>
                <p className="mt-1 text-sm font-medium text-ink">“{activeLang.sample}”</p>
              </div>
            </div>

            {/* Tile 5 (Plum): Compare Medicines */}
            <Link
              to="/compare"
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-plum-border bg-plum-container p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:col-span-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-plum shadow-sm">
                  <GitCompare className="h-5 w-5" aria-hidden="true" />
                </div>
                <ArrowRight
                  className="h-4 w-4 text-plum transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold text-plum-ink">
                  Side-by-Side Medicine Comparison
                </h3>
                <p className="text-xs leading-relaxed text-plum-ink/85">
                  Compare active ingredients, uses, warnings, and interactions across two verified
                  medicines neutrally.
                </p>
              </div>
            </Link>

            {/* Tile 6 (Sage): Symptom Guidance */}
            <Link
              to="/symptoms"
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-verified-border bg-sage-container p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:col-span-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-surface text-sage shadow-sm">
                  <Stethoscope className="h-5 w-5" aria-hidden="true" />
                </div>
                <ArrowRight
                  className="h-4 w-4 text-sage transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold text-sage-ink">
                  AI Symptom Guidance
                </h3>
                <p className="text-xs leading-relaxed text-sage-ink/85">
                  Explore calm, educational symptom check-ins with follow-up questions and
                  urgent-care escalation notices.
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* ============================================================
            HOW IT WORKS — Connected Pathway Stepper
            ============================================================ */}
        <section id="how-it-works" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-widest text-sage">Simple Flow</p>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              {t('howItWorksHeading')}
            </h2>
            <p className="text-sm text-ink-secondary">{t('howItWorksSubheading')}</p>
          </div>

          <div className="relative grid gap-5 md:grid-cols-3">
            {/* Dashed pathway connector (desktop) */}
            <div
              className="pointer-events-none absolute top-11 left-[18%] right-[18%] hidden border-t-2 border-dashed border-mint-accent md:block"
              aria-hidden="true"
            />

            {steps.map(({ number, title, description, icon: Icon, meta, badgeClass, ringClass }) => (
              <div
                key={number}
                className="relative flex flex-col gap-4 rounded-2xl border border-sand-border bg-surface p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-mint-accent hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-xl shadow-sm ${badgeClass}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="font-display text-3xl font-extrabold tracking-tight text-subtle select-none">
                    {number}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="font-display text-base font-bold text-ink">{title}</h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
                </div>

                <div className="mt-auto pt-1">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold text-forest-ink ${ringClass}`}
                  >
                    {meta}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ============================================================
            FOREST CTA BANNER — Editorial Closing Invitation
            ============================================================ */}
        <section className="relative overflow-hidden rounded-3xl bg-forest p-8 text-white shadow-md sm:p-12">
          <div
            className="pointer-events-none absolute inset-0 bg-forest-dots opacity-85"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-16 -bottom-16 h-64 w-64 rounded-full bg-sage/50 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-mint-tint ring-1 ring-white/15">
                <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                MedEase Assistant
              </span>
              <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                Turn fine-print leaflets into calm, readable clarity.
              </h2>
              <p className="text-sm leading-relaxed text-forest-container">
                Upload a PDF leaflet or tablet strip photo to get plain-language summaries,
                highlighted warnings, and cited answers in your preferred language.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-linen px-5 py-3 text-sm font-bold text-forest shadow-sm transition hover:bg-surface"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                Open Dashboard
              </Link>
              <Link
                to="/chat"
                className="inline-flex items-center gap-2 rounded-xl border border-mint-tint/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                Ask MedEase
              </Link>
            </div>
          </div>
        </section>

        {/* ============================================================
            MEDICAL SAFETY DISCLAIMER
            ============================================================ */}
        <section>
          <div className="rounded-2xl border border-caution/30 bg-caution-container p-5 shadow-sm">
            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface/80 text-caution-ink">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-sm font-bold text-caution-ink">
                  {t('disclaimerTitle')}
                </h3>
                <p className="text-xs leading-relaxed text-caution-ink">{t('homeDisclaimer')}</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <Footer />
    </div>
  );
}
