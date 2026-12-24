import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Cpu,
  FileText,
  Globe2,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import FeatureCard from '../components/FeatureCard';
import Footer from '../components/Footer';
import { useLanguage } from '../utils/i18n';

export default function Home() {
  const { t } = useLanguage();

  const features = [
    {
      icon: Sparkles,
      title: t('feat1Title'),
      description: t('feat1Desc'),
    },
    {
      icon: AlertTriangle,
      title: t('feat2Title'),
      description: t('feat2Desc'),
    },
    {
      icon: BookOpenCheck,
      title: t('feat3Title'),
      description: t('feat3Desc'),
    },
    {
      icon: Globe2,
      title: t('feat4Title'),
      description: t('feat4Desc'),
    },
  ];

  const steps = [
    {
      number: t('step1Label'),
      title: t('step1Title'),
      description: t('step1Desc'),
      icon: UploadCloud,
    },
    {
      number: t('step2Label'),
      title: t('step2Title'),
      description: t('step2Desc'),
      icon: Cpu,
    },
    {
      number: t('step3Label'),
      title: t('step3Title'),
      description: t('step3Desc'),
      icon: BookOpenCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50/40">
      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-20 lg:px-8">
          <div className="space-y-6 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-800">
              {t('heroBadge')}
            </span>

            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              {t('heroTitle')}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t('heroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
              >
                {t('simplifyCta')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                {t('howItWorks')}
              </a>
            </div>
          </div>

          {/* CSS + Icon Illustration */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {t('illusOriginalTitle')}
                    </p>
                    <p className="text-[11px] text-slate-500">{t('illusOriginalSub')}</p>
                  </div>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {t('illusBadgeFile')}
                </span>
              </div>

              <div className="flex justify-center">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-white shadow-sm">
                  <ArrowRight className="h-4 w-4 rotate-90" />
                </div>
              </div>

              <div className="rounded-xl border border-teal-200 bg-white p-4 space-y-2.5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-teal-700" />
                  <span className="text-xs font-semibold text-teal-800">
                    {t('illusSimpleTitle')}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{t('illusSimpleQuote')}</p>
                <div className="flex items-center gap-2 pt-1">
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700">
                    {t('illusBadgePlain')}
                  </span>
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                    {t('illusBadgePage')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center mb-12 space-y-2">
          <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            {t('featuresHeading')}
          </h2>
          <p className="text-sm text-slate-600 sm:text-base">{t('featuresSubheading')}</p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feat) => (
            <FeatureCard
              key={feat.title}
              icon={feat.icon}
              title={feat.title}
              description={feat.description}
            />
          ))}
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center mb-12 space-y-2">
            <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              {t('howItWorksHeading')}
            </h2>
            <p className="text-sm text-slate-600 sm:text-base">{t('howItWorksSubheading')}</p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {steps.map(({ number, title, description, icon: Icon }) => (
              <div
                key={number}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-6 shadow-sm"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-100">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    {number}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 mb-2">{title}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Medical Safety Section */}
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-6 shadow-sm">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-amber-950">
                {t('disclaimerTitle')}
              </h3>
              <p className="text-sm leading-relaxed text-amber-900">{t('homeDisclaimer')}</p>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
