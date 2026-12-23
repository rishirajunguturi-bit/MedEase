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

export default function Home() {
  const features = [
    {
      icon: Sparkles,
      title: 'Simple Explanations',
      description: 'Convert complex medical terminology into easy-to-understand language.',
    },
    {
      icon: AlertTriangle,
      title: 'Important Warnings',
      description: 'Identify important precautions and side effects mentioned in the leaflet.',
    },
    {
      icon: BookOpenCheck,
      title: 'Source References',
      description: 'View the original leaflet text supporting AI explanations.',
    },
    {
      icon: Globe2,
      title: 'Multilingual Support',
      description: 'Understand medicine information in your preferred language.',
    },
  ];

  const steps = [
    {
      number: 'Step 1',
      title: 'Upload Your Leaflet.',
      description:
        'Select or drag-and-drop a PDF or image of your medicine package leaflet.',
      icon: UploadCloud,
    },
    {
      number: 'Step 2',
      title: 'AI Understands the Information.',
      description:
        'The system extracts key medical sections, warnings, and instructions for retrieval.',
      icon: Cpu,
    },
    {
      number: 'Step 3',
      title: 'Get Simple Explanations.',
      description:
        'Read plain-language answers in your chosen language alongside original leaflet citations.',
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
              Healthcare Document Simplification
            </span>

            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Understand Your Medicines, Without the Medical Jargon.
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Upload your medicine leaflet and let AI explain its uses, side effects and important
              warnings in simple language.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
              >
                Simplify My Medicine Leaflet
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                How It Works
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
                    <p className="text-xs font-semibold text-slate-900">Original Medicine Leaflet</p>
                    <p className="text-[11px] text-slate-500">Dense clinical terminology & fine print</p>
                  </div>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  PDF / Image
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
                    Simple Explanation + Citation
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  “This medicine helps relieve pain and reduce fever. Check Section: Warnings on
                  Page 2 before taking with other pain relievers.”
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700">
                    Plain Language
                  </span>
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                    Page 2 Reference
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
            Built for Clarity and Patient Safety
          </h2>
          <p className="text-sm text-slate-600 sm:text-base">
            Every explanation is structured to help you read your leaflet with confidence.
          </p>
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
              How It Works
            </h2>
            <p className="text-sm text-slate-600 sm:text-base">
              Three straightforward steps from dense leaflet text to clear understanding.
            </p>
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
                Medical Safety Disclaimer
              </h3>
              <p className="text-sm leading-relaxed text-amber-900">
                This application provides simplified explanations of medicine leaflets for
                informational purposes only. It does not replace professional medical advice. Always
                consult a qualified doctor or pharmacist for dosage and treatment decisions.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
