import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, ExternalLink, Globe } from 'lucide-react';

export default function SourceCitation({
  sourceType = 'leaflet',
  source = 'Uploaded Medicine Leaflet',
  section,
  page,
  excerpt,
  extractionMethod,
  organization,
  url,
  sourceCategory,
  retrievalDate,
}) {
  const [expanded, setExpanded] = useState(false);

  if (sourceType === 'external') {
    const label = source || organization || sourceCategory || 'External Medical Source';
    return (
      <div className="rounded-lg border border-info-border bg-info-container/60 px-2.5 py-1.5 text-[11px] text-ink-secondary flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Globe className="h-3.5 w-3.5 shrink-0 text-info" />
          <span className="font-semibold text-info-ink shrink-0">External:</span>
          <span className="truncate text-ink">{label}</span>
          {retrievalDate && (
            <span className="hidden sm:inline text-[10px] text-ink-subtle shrink-0">
              • {retrievalDate}
            </span>
          )}
        </div>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-info hover:text-info-ink hover:underline shrink-0"
          >
            Source
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        )}
      </div>
    );
  }

  if (!section && !page && !excerpt) return null;

  return (
    <div className="rounded-lg border border-sand-border bg-subtle/60 text-[11px] text-ink-secondary overflow-hidden">
      <button
        type="button"
        onClick={() => excerpt && setExpanded((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left ${
          excerpt ? 'cursor-pointer hover:bg-subtle transition-colors' : 'cursor-default'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          <span className="inline-flex items-center gap-1 font-semibold text-forest-ink shrink-0">
            <BookOpen className="h-3 w-3 text-forest" />
            Leaflet
          </span>
          {page !== undefined && page !== null && (
            <span className="rounded bg-info-container px-1.5 py-0.5 text-[10px] font-semibold text-info-ink border border-info-border shrink-0">
              p. {page}
            </span>
          )}
          {section && (
            <span className="truncate max-w-[260px] text-ink-secondary">{section}</span>
          )}
          {extractionMethod && (
            <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-subtle border border-sand-border shrink-0">
              {extractionMethod}
            </span>
          )}
        </div>

        {excerpt && (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-forest shrink-0">
            {expanded ? (
              <>
                Hide <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                View <ChevronDown className="h-3 w-3" />
              </>
            )}
          </span>
        )}
      </button>

      {expanded && excerpt && (
        <div className="border-t border-sand-border bg-surface px-3 py-2">
          <p className="border-l-2 border-forest pl-2 text-[11px] text-ink-secondary leading-relaxed whitespace-pre-line">
            {excerpt}
          </p>
        </div>
      )}
    </div>
  );
}
