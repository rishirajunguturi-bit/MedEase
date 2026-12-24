import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, ExternalLink, FileText, Globe } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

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
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);

  if (sourceType === 'external') {
    return (
      <div className="rounded-xl border border-info-border bg-info-container/70 p-3.5 text-xs text-ink-secondary space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-info-ink">
            <Globe className="h-3.5 w-3.5 text-info" />
            {t('externalSource')}
          </span>
          {retrievalDate && (
            <span className="text-[11px] text-ink-subtle">Retrieved: {retrievalDate}</span>
          )}
        </div>
        {sourceCategory && (
          <p className="text-info-ink">
            <span className="font-semibold">Category:</span> {sourceCategory}
          </p>
        )}
        {organization && (
          <p className="text-ink-secondary">
            <span className="font-semibold">Organization:</span> {organization}
          </p>
        )}
        {source && (
          <p className="text-ink-secondary">
            <span className="font-semibold">Title:</span> {source}
          </p>
        )}
        {url && (
          <p className="truncate">
            <span className="font-semibold text-ink-secondary">Reference: </span>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-info underline hover:text-info-ink"
            >
              {url}
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </p>
        )}
      </div>
    );
  }

  if (!section && !page && !excerpt) return null;

  return (
    <div className="rounded-xl border border-sand-border bg-subtle/60 text-xs text-ink-secondary overflow-hidden">
      <button
        type="button"
        onClick={() => excerpt && setExpanded((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left ${
          excerpt ? 'cursor-pointer hover:bg-subtle transition-colors' : 'cursor-default'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 font-semibold text-ink">
          <span className="inline-flex items-center gap-1.5 text-forest-ink uppercase tracking-wider">
            <BookOpen className="h-3.5 w-3.5 text-forest" />
            {t('uploadedLeafletSource')}
          </span>
          {page !== undefined && page !== null && (
            <span className="inline-flex items-center gap-1 rounded-md bg-info-container px-2 py-0.5 border border-info-border text-info-ink">
              <FileText className="h-3 w-3 text-info" />
              {t('pageNumber')}: {page}
            </span>
          )}
          {section && (
            <span className="rounded-md bg-surface px-2 py-0.5 border border-sand-border text-ink-secondary">
              Section: {section}
            </span>
          )}
          {extractionMethod && (
            <span className="rounded-md bg-surface px-2 py-0.5 border border-sand-border text-ink-subtle font-medium">
              {extractionMethod}
            </span>
          )}
        </div>

        {excerpt && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-forest shrink-0">
            {expanded ? (
              <>
                Hide passage
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                View passage
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        )}
      </button>

      {expanded && excerpt && (
        <div className="border-t border-sand-border bg-surface px-3.5 py-3">
          <p className="border-l-2 border-forest pl-2.5 text-xs text-ink-secondary leading-relaxed whitespace-pre-line">
            {excerpt}
          </p>
        </div>
      )}
    </div>
  );
}
