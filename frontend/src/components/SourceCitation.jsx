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
      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs text-slate-700 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-blue-800">
            <Globe className="h-3.5 w-3.5" />
            {t('externalSource')}
          </span>
          {retrievalDate && (
            <span className="text-[11px] text-slate-500">Retrieved: {retrievalDate}</span>
          )}
        </div>
        {sourceCategory && (
          <p className="text-blue-800">
            <span className="font-semibold">Category:</span> {sourceCategory}
          </p>
        )}
        {organization && (
          <p className="text-slate-700">
            <span className="font-semibold">Organization:</span> {organization}
          </p>
        )}
        {source && (
          <p className="text-slate-700">
            <span className="font-semibold">Title:</span> {source}
          </p>
        )}
        {url && (
          <p className="truncate">
            <span className="font-semibold text-slate-700">Reference: </span>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-700 underline hover:text-blue-900"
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
    <div className="rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 overflow-hidden">
      <button
        type="button"
        onClick={() => excerpt && setExpanded((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left ${
          excerpt ? 'cursor-pointer hover:bg-slate-100/80 transition-colors' : 'cursor-default'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
          <span className="inline-flex items-center gap-1.5 text-teal-700 uppercase tracking-wider">
            <BookOpen className="h-3.5 w-3.5" />
            {t('uploadedLeafletSource')}
          </span>
          {page !== undefined && page !== null && (
            <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 border border-blue-100 text-blue-700">
              <FileText className="h-3 w-3" />
              {t('pageNumber')}: {page}
            </span>
          )}
          {section && (
            <span className="rounded-md bg-white px-2 py-0.5 border border-slate-200 text-slate-700">
              Section: {section}
            </span>
          )}
          {extractionMethod && (
            <span className="rounded-md bg-white px-2 py-0.5 border border-slate-200 text-slate-500 font-medium">
              {extractionMethod}
            </span>
          )}
        </div>

        {excerpt && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 shrink-0">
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
        <div className="border-t border-slate-200 bg-white px-3.5 py-3">
          <p className="border-l-2 border-teal-600 pl-2.5 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
            {excerpt}
          </p>
        </div>
      )}
    </div>
  );
}
