import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, FileText } from 'lucide-react';

export default function SourceCitation({
  source = 'Uploaded Medicine Leaflet',
  section,
  page,
  excerpt,
  extractionMethod,
}) {
  const [expanded, setExpanded] = useState(false);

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
          <span className="inline-flex items-center gap-1.5 text-teal-700">
            <BookOpen className="h-3.5 w-3.5" />
            Source: {source}
          </span>
          {page !== undefined && page !== null && (
            <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 border border-blue-100 text-blue-700">
              <FileText className="h-3 w-3" />
              Page: {page}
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
