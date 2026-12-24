import { useState } from 'react';
import { AlertTriangle, Bot, Globe, Languages, Sparkles, User } from 'lucide-react';
import { translateText } from '../services/api';
import { LANGUAGE_OPTIONS, useLanguage } from '../utils/i18n';
import SourceCitation from './SourceCitation';
import WarningCard from './WarningCard';

export default function ChatMessage({ message }) {
  const { language: activeLangCode, t } = useLanguage();
  const [overrideText, setOverrideText] = useState(null);
  const [overrideLangCode, setOverrideLangCode] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');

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

  const displayedContent = overrideText !== null ? overrideText : message.content;
  const displayedLangCode = overrideLangCode || message.languageCode || 'en';
  const activeOption = LANGUAGE_OPTIONS.find((l) => l.code === activeLangCode);
  const displayedOption = LANGUAGE_OPTIONS.find((l) => l.code === displayedLangCode);

  const canTranslate =
    !message.isSample &&
    displayedContent &&
    activeLangCode &&
    displayedLangCode !== activeLangCode;

  const handleTranslateMessage = async () => {
    setTranslating(true);
    setTranslateError('');
    try {
      const sourceText = message.englishAnswer || message.content;
      if (activeLangCode === 'en') {
        setOverrideText(sourceText);
        setOverrideLangCode('en');
      } else {
        const res = await translateText({
          text: sourceText,
          targetLanguage: activeLangCode,
        });
        setOverrideText(res.translated_text);
        setOverrideLangCode(res.target_language);
      }
    } catch (err) {
      setTranslateError(
        err.message || 'Translation failed; keeping original answer.'
      );
    } finally {
      setTranslating(false);
    }
  };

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
                ? t('noInformationFound')
                : t('retrievedInformation')}
            </span>

            <div className="flex items-center gap-2">
              {canTranslate && (
                <button
                  type="button"
                  onClick={handleTranslateMessage}
                  disabled={translating}
                  className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 disabled:opacity-50"
                >
                  <Languages className="h-3 w-3" />
                  {translating
                    ? t('translating')
                    : `${t('translateTo')} ${activeOption?.label || activeLangCode}`}
                </button>
              )}
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {displayedOption?.label || message.language || 'English'}
              </span>
            </div>
          </div>

          {(message.translationNotice || translateError) && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>{translateError || message.translationNotice}</span>
            </div>
          )}

          {displayedContent && (
            <div className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
              {displayedContent}
            </div>
          )}

          {message.warning && (
            <WarningCard
              category={message.warning.category}
              title={message.warning.title}
              message={message.warning.message}
            />
          )}

          {/* Phase 4.1 + 5: Hybrid Sources (preserved in original language/URLs) */}
          {infoSources.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t('supportingReferences')}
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

          {infoSources.length === 0 && legacySources.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t('supportingReferences')}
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
