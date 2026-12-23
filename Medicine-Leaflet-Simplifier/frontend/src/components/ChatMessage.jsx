import { Bot, Sparkles, User } from 'lucide-react';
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

  const hasSources = Array.isArray(message.sources) && message.sources.length > 0;

  return (
    <div className="flex justify-start">
      <div className="flex max-w-3xl items-start gap-2.5 w-full">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 border border-teal-200 mt-1">
          <Bot className="h-4 w-4" />
        </div>

        <div className="flex-1 rounded-2xl rounded-tl-sm border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              {!message.isSample && <Sparkles className="h-3.5 w-3.5" />}
              {message.isSample
                ? 'Sample Demonstration Response'
                : message.answerStatus === 'insufficient_context'
                ? 'Insufficient Leaflet Information'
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

          {/* Phase 4: Clickable Source Citations */}
          {hasSources && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Supporting References (click to view original passage)
              </p>
              {message.sources.map((src) => (
                <SourceCitation
                  key={src.chunk_id}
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
