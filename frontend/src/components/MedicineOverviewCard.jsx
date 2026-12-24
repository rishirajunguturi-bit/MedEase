import { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Loader2,
  Pill,
  RefreshCw,
} from 'lucide-react';

export default function MedicineOverviewCard({
  summaryData,
  loading,
  error,
  onRetry,
  onRequestConfirm,
}) {
  const [expanded, setExpanded] = useState(false);

  if (loading) {
    return (
      <div className="rounded-xl border border-verified-border bg-surface p-5 shadow-sm">
        <div className="flex items-center gap-3 text-sm font-medium text-forest-ink">
          <Loader2 className="h-4 w-4 animate-spin text-forest" />
          Generating automatic Medicine Overview &amp; Quick Information Card...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-danger/30 bg-danger-container p-4 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-danger-ink">
          <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-container shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!summaryData) return null;

  const quick = summaryData.quick_info || {};
  const isExternal = summaryData.source_origin === 'external_medical_info';
  const isLeaflet = summaryData.source_origin === 'uploaded_leaflet';
  const needsConfirmation = summaryData.summary_status === 'needs_confirmation';

  return (
    <div className="rounded-xl border border-sand-border bg-surface p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sand-border/70 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-container text-forest border border-verified-border">
            <Pill className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              Medicine Overview — {summaryData.medicine_name}
            </h2>
            <p className="text-xs text-ink-subtle">
              Automatic summary generated after document processing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isLeaflet && (
            <span className="inline-flex items-center gap-1 rounded-full bg-verified-container px-2.5 py-1 text-[11px] font-semibold text-verified-ink border border-verified-border">
              <BookOpen className="h-3 w-3 text-verified" />
              Uploaded Leaflet
            </span>
          )}
          {isExternal && (
            <span className="inline-flex items-center gap-1 rounded-full bg-info-container px-2.5 py-1 text-[11px] font-semibold text-info-ink border border-info-border">
              <Globe className="h-3 w-3 text-info" />
              Verified External Medical Source
            </span>
          )}
        </div>
      </div>

      {/* Summary Text */}
      {needsConfirmation ? (
        <div className="rounded-lg border border-caution/30 bg-caution-container p-3.5 text-xs text-caution-ink flex flex-wrap items-center justify-between gap-3">
          <p className="leading-relaxed">{summaryData.summary}</p>
          {onRequestConfirm && (
            <button
              type="button"
              onClick={onRequestConfirm}
              className="rounded-lg bg-caution px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              Confirm Medicine Details
            </button>
          )}
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-ink-secondary">{summaryData.summary}</p>
      )}

      {/* Quick Information Card */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
        {[
          { label: 'Brand Name', value: quick.brand_name },
          { label: 'Active Ingredient', value: quick.active_ingredient },
          { label: 'Strength', value: quick.strength },
          { label: 'Dosage Form', value: quick.dosage_form },
          { label: 'Manufacturer', value: quick.manufacturer },
          { label: 'Medicine Category', value: quick.medicine_category },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-sand-border/70 bg-subtle/50 px-3 py-2"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
              {item.label}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-ink break-words">
              {item.value || 'Not available in the provided information'}
            </p>
          </div>
        ))}
      </div>

      {/* Expandable Detailed Information & Sources */}
      {(summaryData.detailed_information || (summaryData.sources && summaryData.sources.length > 0)) && (
        <div className="border-t border-sand-border/70 pt-2.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:text-forest-hover"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {expanded ? 'Hide Detailed Information & Sources' : 'View Detailed Information & Sources'}
          </button>

          {expanded && (
            <div className="mt-3 space-y-3 rounded-lg border border-sand-border bg-subtle/50 p-3.5 text-xs text-ink-secondary">
              {summaryData.detailed_information && (
                <p className="leading-relaxed whitespace-pre-line">{summaryData.detailed_information}</p>
              )}
              {summaryData.sources && summaryData.sources.length > 0 && (
                <div className="space-y-1.5 border-t border-sand-border pt-2">
                  <p className="font-semibold text-ink-subtle uppercase tracking-wider text-[10px]">
                    Supporting Sources
                  </p>
                  {summaryData.sources.map((src, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                      <span className="font-semibold text-ink">{src.source_title}</span>
                      {src.page_number && (
                        <span className="rounded bg-info-container px-1.5 py-0.5 text-info-ink">
                          Page {src.page_number}
                        </span>
                      )}
                      {src.url && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-forest hover:underline"
                        >
                          Source link <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
