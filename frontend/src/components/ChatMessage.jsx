import { Bot, Globe, Sparkles, User } from 'lucide-react';
import SourceCitation from './SourceCitation';
import WarningCard from './WarningCard';

export default function ChatMessage({ message }) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-2xl items-start gap-2.5">
          <div className="rounded-2xl rounded-tr-sm bg-teal-700 px-4 py-3 text-sm text-white shadow-sm">
            <p className="leading-relaxed whitespace-pre-line">{message.content}</p>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
            <User className="h-4 w-4" />
          </div>
        </div>
      </div>
    );
  }

  const infoSources = Array.isArray(message.informationSources)
    ? message.informationSources
    : [];
  const legacySources = Array.isArray(message.sources) ? message.sources : [];
  const isExternal = message.sourceOrigin === 'external_medical_info';

  return (
    <div className="flex justify-start">
      <div className="flex max-w-3xl items-start gap-2.5 w-full">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 border border-teal-200 mt-1">
          <Bot className="h-4 w-4" />
        </div>

        <div className="flex-1 rounded-2xl rounded-tl-sm border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isExternal ? 'text-blue-700' : 'text-teal-700'
              }`}
            >
              {isExternal ? (
                <Globe className="h-3.5 w-3.5" />
              ) : (
                !message.isSample && <Sparkles className="h-3.5 w-3.5" />
              )}
              {message.isSample
                ? 'Sample Demonstration Response'
                : isExternal
                ? 'External Medical Information (Not from Uploaded File)'
                : message.answerStatus === 'needs_confirmation'
                ? 'Medicine Confirmation Required'
                : message.answerStatus === 'insufficient_context'
                ? 'Insufficient Information'
                : 'Simplified Leaflet Explanation'}
            </span>
            {message.language && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {message.language}
              </span>
            )}
          </div>

          {message.content && (
            <div className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
              {message.content}
            </div>
          )}

          {message.warning && (
            <WarningCard
              category={message.warning.category}
              title={message.warning.title}
              message={message.warning.message}
            />
          )}

          {/* Phase 4.1: Hybrid Sources (Uploaded Leaflet vs External Medical Info) */}
          {infoSources.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Supporting References
              </p>
              {infoSources.map((src, idx) => (
                <SourceCitation
                  key={`${src.source_type}-${idx}`}
                  sourceType={src.source_type}
                  source={src.source_title}
                  page={src.page_number}
                  extractionMethod={src.extraction_method}
                  excerpt={src.text}
                  organization={src.organization}
                  url={src.url}
                  retrievalDate={src.retrieval_date}
                />
              ))}
            </div>
          )}

          {/* Fallback for legacy leaflet-only sources array */}
          {infoSources.length === 0 && legacySources.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Supporting References (click to view original passage)
              </p>
              {legacySources.map((src) => (
                <SourceCitation
                  key={src.chunk_id}
                  sourceType="leaflet"
                  source="Uploaded Medicine Leaflet"
                  page={src.page_number}
                  extractionMethod={src.extraction_method}
                  excerpt={src.text}
                />
              ))}
            </div>
          )}

          {message.citation && (
            <SourceCitation
              sourceType="leaflet"
              source={message.citation.source}
              section={message.citation.section}
              page={message.citation.page}
              excerpt={message.citation.excerpt}
            />
          )}
        </div>
      </div>
    </div>
  );
}
