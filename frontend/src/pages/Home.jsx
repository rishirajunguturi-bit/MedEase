import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpenCheck,
  FileText,
  Languages,
  ScanText,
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
      accentClass: 'bg-forest-container text-forest',
    },
    {
      icon: AlertTriangle,
      title: t('feat2Title'),
      description: t('feat2Desc'),
      accentClass: 'bg-terracotta-container text-terracotta',
    },
    {
      icon: BookOpenCheck,
      title: t('feat3Title'),
      description: t('feat3Desc'),
      accentClass: 'bg-info-container text-info',
    },
    {
      icon: Languages,
      title: t('feat4Title'),
      description: t('feat4Desc'),
      accentClass: 'bg-indigoBrand-container text-indigoBrand',
    },
  ];

  const steps = [
    {
      index: 1,
      title: t('step1Title'),
      description: t('step1Desc'),
      icon: UploadCloud,
      iconClass: 'bg-forest text-white shadow-sm',
    },
    {
      index: 2,
      title: t('step2Title'),
      description: t('step2Desc'),
      icon: ScanText,
      iconClass: 'bg-forest-container text-forest',
    },
    {
      index: 3,
      title: t('step3Title'),
      description: t('step3Desc'),
      icon: BookOpenCheck,
      iconClass: 'bg-forest-container text-forest',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-linen">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-10">
        {/* Hero Card */}
        <section className="rounded-2xl border border-sand-border bg-surface p-7 sm:p-10 shadow-sm">
          <div className="max-w-3xl space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-verified-border bg-forest-container px-3 py-1 text-xs font-semibold text-forest-ink">
              <span className="h-1.5 w-1.5 rounded-full bg-forest" aria-hidden="true" />
              {t('heroBadge')}
            </span>

            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              {t('heroTitle')}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              {t('heroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-forest px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-hover"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                {t('simplifyCta')}
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-lg border border-sand-border bg-surface px-5 py-2.5 text-sm font-semibold text-ink transition hover:bg-subtle"
              >
                {t('howItWorks')}
              </a>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
              {t('featuresHeading')}
            </h2>
            <p className="text-sm text-ink-secondary">{t('featuresSubheading')}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feat) => (
              <FeatureCard
                key={feat.title}
                icon={feat.icon}
                title={feat.title}
                description={feat.description}
                accentClass={feat.accentClass}
              />
            ))}
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
              {t('howItWorksHeading')}
            </h2>
            <p className="text-sm text-ink-secondary">{t('howItWorksSubheading')}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {steps.map(({ index, title, description, icon: Icon, iconClass }) => (
              <div
                key={index}
                className="rounded-xl border border-sand-border bg-surface p-5 shadow-sm transition hover:border-mint-accent space-y-3.5"
              >
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${iconClass}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-display text-sm font-bold text-ink">
                    {index}. {title}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Medical Safety Disclaimer */}
        <section>
          <div className="rounded-xl border border-caution/30 bg-caution-container p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 shrink-0 text-caution-ink mt-0.5" aria-hidden="true" />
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
