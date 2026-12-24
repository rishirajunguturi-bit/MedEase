import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';

const CATEGORY_STYLES = {
  'Important Warning': {
    border: 'border-rose-200',
    bg: 'bg-rose-50/70',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: AlertOctagon,
    iconColor: 'text-rose-600',
  },
  Precaution: {
    border: 'border-amber-200',
    bg: 'bg-amber-50/70',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
  },
  'Possible Side Effect': {
    border: 'border-blue-200',
    bg: 'bg-blue-50/60',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: Info,
    iconColor: 'text-blue-600',
  },
  Interaction: {
    border: 'border-purple-200',
    bg: 'bg-purple-50/60',
    badge: 'bg-purple-100 text-purple-800 border-purple-200',
    icon: ShieldAlert,
    iconColor: 'text-purple-600',
  },
  'Other Safety Information': {
    border: 'border-slate-200',
    bg: 'bg-slate-50',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Info,
    iconColor: 'text-slate-600',
  },
};

export default function PrecautionHighlights({ warningsData, loading, error, onRetry }) {
  const [expandedIds, setExpandedIds] = useState({});

  const toggleOriginal = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          Extracting Important Precautions &amp; Warnings from your leaflet...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm flex items-center justify-between gap-3">
        <span className="text-xs text-rose-800">
          Warning extraction failed: {error}
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!warningsData) return null;

  const warnings = warningsData.warnings || [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-amber-600" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Important Precautions &amp; Warnings
          </h2>
        </div>
        <span className="text-xs font-medium text-slate-500">
          {warnings.length} highlight{warnings.length === 1 ? '' : 's'} grounded in document
        </span>
      </div>

      {warnings.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
          {warningsData.message ||
            'No identifiable warning, precaution, or side-effect sections were found in the uploaded document.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {warnings.map((w) => {
            const style = CATEGORY_STYLES[w.category] || CATEGORY_STYLES['Other Safety Information'];
            const Icon = style.icon;
            const isOpen = Boolean(expandedIds[w.warning_id]);
            return (
              <div
                key={w.warning_id}
                className={`rounded-lg border ${style.border} ${style.bg} px-4 py-3 space-y-1.5`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.badge}`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${style.iconColor}`} />
                      {w.category}
                    </span>
                    {w.section_name && (
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {w.section_name}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
                      Page {w.page_number}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleOriginal(w.warning_id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900"
                    >
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      {isOpen ? 'Hide original' : 'View original'}
                    </button>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-800">
                  {w.simplified_explanation}
                </p>

                {isOpen && (
                  <p className="mt-1.5 rounded-lg border border-slate-200 bg-white/90 p-2.5 text-[11px] leading-relaxed text-slate-600 whitespace-pre-line">
                    {w.original_text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
