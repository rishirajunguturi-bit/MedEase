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
      <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3 text-sm font-medium text-teal-800">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          Generating automatic Medicine Overview &amp; Quick Information Card...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 shrink-0"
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
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-100">
            <Pill className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Medicine Overview — {summaryData.medicine_name}
            </h2>
            <p className="text-xs text-slate-500">
              Automatic summary generated after document processing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isLeaflet && (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 border border-teal-200">
              <BookOpen className="h-3 w-3" />
              Uploaded Leaflet
            </span>
          )}
          {isExternal && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 border border-blue-200">
              <Globe className="h-3 w-3" />
              Verified External Medical Source
            </span>
          )}
        </div>
      </div>

      {/* Summary Text */}
      {needsConfirmation ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
          <p className="leading-relaxed">{summaryData.summary}</p>
          {onRequestConfirm && (
            <button
              type="button"
              onClick={onRequestConfirm}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Confirm Medicine Details
            </button>
          )}
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-slate-700">{summaryData.summary}</p>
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
            className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {item.label}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-slate-800 break-words">
              {item.value || 'Not available in the provided information'}
            </p>
          </div>
        ))}
      </div>

      {/* Expandable Detailed Information & Sources */}
      {(summaryData.detailed_information || (summaryData.sources && summaryData.sources.length > 0)) && (
        <div className="border-t border-slate-100 pt-2.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {expanded ? 'Hide Detailed Information & Sources' : 'View Detailed Information & Sources'}
          </button>

          {expanded && (
            <div className="mt-3 space-y-3 rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-700">
              {summaryData.detailed_information && (
                <p className="leading-relaxed whitespace-pre-line">{summaryData.detailed_information}</p>
              )}
              {summaryData.sources && summaryData.sources.length > 0 && (
                <div className="space-y-1.5 border-t border-slate-200 pt-2">
                  <p className="font-semibold text-slate-600 uppercase tracking-wider text-[10px]">
                    Supporting Sources
                  </p>
                  {summaryData.sources.map((src, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-800">{src.source_title}</span>
                      {src.page_number && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700">
                          Page {src.page_number}
                        </span>
                      )}
                      {src.url && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-teal-700 hover:underline"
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
