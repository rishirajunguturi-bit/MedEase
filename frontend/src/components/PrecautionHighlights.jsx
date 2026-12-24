import { useMemo, useState } from 'react';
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
    border: 'border-danger/30',
    bg: 'bg-danger-container/60',
    badge: 'bg-danger-container text-danger-ink border-danger/30',
    icon: AlertOctagon,
    iconColor: 'text-danger',
  },
  Precaution: {
    border: 'border-caution/30',
    bg: 'bg-caution-container/60',
    badge: 'bg-caution-container text-caution-ink border-caution/30',
    icon: AlertTriangle,
    iconColor: 'text-caution',
  },
  'Possible Side Effect': {
    border: 'border-info-border',
    bg: 'bg-info-container/60',
    badge: 'bg-info-container text-info-ink border-info-border',
    icon: Info,
    iconColor: 'text-info',
  },
  Interaction: {
    border: 'border-plum-border',
    bg: 'bg-plum-container/60',
    badge: 'bg-plum-container text-plum-ink border-plum-border',
    icon: ShieldAlert,
    iconColor: 'text-plum',
  },
  'Other Safety Information': {
    border: 'border-sand-border',
    bg: 'bg-subtle/60',
    badge: 'bg-subtle text-ink-secondary border-sand-border',
    icon: Info,
    iconColor: 'text-ink-subtle',
  },
};

const INITIAL_VISIBLE_COUNT = 3;

export default function PrecautionHighlights({ warningsData, loading, error, onRetry }) {
  const [expandedIds, setExpandedIds] = useState({});
  const [showAll, setShowAll] = useState(false);

  const uniqueWarnings = useMemo(() => {
    const raw = warningsData?.warnings || [];
    const seen = new Set();
    return raw.filter((w) => {
      const key = `${(w.category || '').trim().toLowerCase()}::${(w.simplified_explanation || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [warningsData]);

  const toggleOriginal = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-sand-border bg-surface p-4 shadow-sm">
        <div className="flex items-center gap-2.5 text-sm font-medium text-ink-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-forest" />
          Extracting precautions &amp; warnings...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-danger/30 bg-danger-container p-4 shadow-sm flex items-center justify-between gap-3">
        <span className="text-xs text-danger-ink">
          Warning extraction failed: {error}
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-container"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!warningsData) return null;

  const visibleWarnings = showAll
    ? uniqueWarnings
    : uniqueWarnings.slice(0, INITIAL_VISIBLE_COUNT);
  const hiddenCount = Math.max(0, uniqueWarnings.length - INITIAL_VISIBLE_COUNT);

  return (
    <div className="rounded-xl border border-sand-border bg-surface p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-sand-border/70 pb-2.5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-caution" />
          <h2 className="font-display text-sm sm:text-base font-bold text-ink">
            Precautions &amp; Warnings
          </h2>
        </div>
        <span className="text-[11px] font-medium text-ink-subtle">
          {uniqueWarnings.length} key highlight{uniqueWarnings.length === 1 ? '' : 's'}
        </span>
      </div>

      {uniqueWarnings.length === 0 ? (
        <div className="rounded-lg border border-sand-border bg-subtle/60 p-3 text-xs text-ink-secondary">
          {warningsData.message ||
            'No warning, precaution, or side-effect sections found in this document.'}
        </div>
      ) : (
        <div className="space-y-2">
          {visibleWarnings.map((w) => {
            const style = CATEGORY_STYLES[w.category] || CATEGORY_STYLES['Other Safety Information'];
            const Icon = style.icon;
            const isOpen = Boolean(expandedIds[w.warning_id]);
            return (
              <div
                key={w.warning_id}
                className={`rounded-lg border ${style.border} ${style.bg} px-3.5 py-2.5 space-y-1`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                    >
                      <Icon className={`h-3 w-3 ${style.iconColor}`} />
                      {w.category}
                    </span>
                    <span className="rounded bg-surface/90 px-1.5 py-0.5 text-[10px] font-semibold text-ink border border-sand-border">
                      p. {w.page_number}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleOriginal(w.warning_id)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-forest hover:text-forest-hover"
                  >
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    {isOpen ? 'Hide' : 'Original'}
                  </button>
                </div>

                <p className={`text-xs leading-snug text-ink ${isOpen ? '' : 'line-clamp-2'}`}>
                  {w.simplified_explanation}
                </p>

                {isOpen && (
                  <p className="mt-1.5 rounded-lg border border-sand-border bg-surface/95 p-2.5 text-[11px] leading-relaxed text-ink-secondary whitespace-pre-line">
                    {w.original_text}
                  </p>
                )}
              </div>
            );
          })}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sand-border bg-linen py-2 text-xs font-semibold text-forest transition hover:bg-subtle"
            >
              {showAll ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Show fewer
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Show {hiddenCount} more highlight{hiddenCount === 1 ? '' : 's'}
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
