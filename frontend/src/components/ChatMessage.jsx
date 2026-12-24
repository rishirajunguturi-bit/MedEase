import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Globe,
  Languages,
  Sparkles,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { translateText } from '../services/api';
import { LANGUAGE_OPTIONS, useLanguage } from '../utils/i18n';
import SourceCitation from './SourceCitation';
import WarningCard from './WarningCard';

function renderInlineBold(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

function FormattedAnswer({ content }) {
  if (!content) return null;
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-ink-secondary">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ') || line.startsWith('## ')) {
          return (
            <h4 key={idx} className="font-display text-sm font-bold text-ink pt-1">
              {line.replace(/^#{2,3}\s+/, '')}
            </h4>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
              <span>{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export default function ChatMessage({ message, isLatest = false, onFollowUpClick, isSending = false }) {
  const { language: activeLangCode, t } = useLanguage();
  const [overrideText, setOverrideText] = useState(null);
  const [overrideLangCode, setOverrideLangCode] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && isSpeaking) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSpeaking]);

  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-2xl items-start gap-2.5">
          <div className="rounded-2xl rounded-tr-sm bg-forest px-4 py-3 text-sm text-white shadow-sm">
            <p className="leading-relaxed whitespace-pre-line">{message.content}</p>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-info-container text-info">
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

  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const handleToggleSpeech = () => {
    if (!speechSupported || !displayedContent) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(displayedContent.replace(/\*\*/g, ''));
    const langMap = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN' };
    utterance.lang = langMap[displayedLangCode] || 'en-US';
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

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
      setTranslateError(err.message || 'Translation failed; keeping original answer.');
    } finally {
      setTranslating(false);
    }
  };

  const rawInfoSources = Array.isArray(message.informationSources) ? message.informationSources : [];
  const infoSources = rawInfoSources.filter((src, idx, arr) => {
    const key = `${src.source_type}|${src.page_number}|${(src.section_name || '').trim().toLowerCase()}|${src.url || ''}`;
    return (
      arr.findIndex(
        (s) =>
          `${s.source_type}|${s.page_number}|${(s.section_name || '').trim().toLowerCase()}|${s.url || ''}` === key
      ) === idx
    );
  });
  const legacySources = Array.isArray(message.sources) ? message.sources : [];
  const medicalTerms = Array.isArray(message.medicalTerms) ? message.medicalTerms : [];
  const followUps = Array.isArray(message.followUpQuestions) ? message.followUpQuestions : [];
  const isExternal = message.sourceOrigin === 'external_medical_info';

  return (
    <div className="flex justify-start">
      <div className="flex max-w-3xl items-start gap-2.5 w-full">
        <div className="relative mt-1 shrink-0">
          {isSpeaking && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full bg-mint-accent/45 animate-mic-ripple"
            />
          )}
          <div
            className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
              isSpeaking
                ? 'bg-forest text-white border-forest shadow-sm'
                : 'bg-forest-container text-forest border-verified-border'
            }`}
          >
            <Bot className="h-4 w-4" />
          </div>
        </div>

        <div className="flex-1 rounded-2xl rounded-tl-sm border border-sand-border bg-surface p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-border/70 pb-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isExternal ? 'text-info' : 'text-forest'
              }`}
            >
              {isExternal ? (
                <Globe className="h-3.5 w-3.5" />
              ) : (
                !message.isSample && <Sparkles className="h-3.5 w-3.5" />
              )}
              {message.isSample
                ? 'Sample Demonstration Response'
                : message.answerStatus === 'safety_blocked'
                ? 'Medical Safety Guidance'
                : isExternal
                ? 'AI-generated explanation • External Medicine Source'
                : message.answerStatus === 'needs_confirmation'
                ? 'Medicine Confirmation Required'
                : message.answerStatus === 'insufficient_context'
                ? t('noInformationFound')
                : `AI-generated explanation • ${t('retrievedInformation')}`}
            </span>

            <div className="flex items-center gap-2">
              {speechSupported && displayedContent && (
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  aria-pressed={isSpeaking}
                  title={isSpeaking ? 'Stop reading' : 'Read answer aloud'}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-medium transition ${
                    isSpeaking
                      ? 'border-verified-border bg-forest-container text-forest-ink shadow-sm'
                      : 'border-sand-border bg-surface text-ink-secondary hover:bg-subtle'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <span className="inline-flex items-center gap-0.5 h-3" aria-hidden="true">
                        <span className="w-0.5 h-2 rounded-full bg-forest animate-voice-bar" style={{ animationDelay: '0ms' }} />
                        <span className="w-0.5 h-3 rounded-full bg-forest animate-voice-bar" style={{ animationDelay: '160ms' }} />
                        <span className="w-0.5 h-2 rounded-full bg-forest animate-voice-bar" style={{ animationDelay: '300ms' }} />
                      </span>
                      <VolumeX className="h-3 w-3 text-danger" />
                      Speaking
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3 w-3 text-forest" />
                      Listen
                    </>
                  )}
                </button>
              )}

              {canTranslate && (
                <button
                  type="button"
                  onClick={handleTranslateMessage}
                  disabled={translating}
                  className="inline-flex items-center gap-1 rounded-md border border-indigoBrand-border bg-indigoBrand-container px-2 py-0.5 text-[11px] font-semibold text-indigoBrand-ink hover:bg-indigoBrand-border/50 disabled:opacity-50"
                >
                  <Languages className="h-3 w-3" />
                  {translating
                    ? t('translating')
                    : `${t('translateTo')} ${activeOption?.label || activeLangCode}`}
                </button>
              )}

              <span className="rounded-md bg-indigoBrand-container px-2 py-0.5 text-[11px] font-medium text-indigoBrand-ink">
                {displayedOption?.label || message.language || 'English'}
              </span>
            </div>
          </div>

          {(message.translationNotice || translateError) && (
            <div className="flex items-center gap-2 rounded-lg border border-caution/30 bg-caution-container px-3 py-2 text-xs text-caution-ink">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-caution" />
              <span>{translateError || message.translationNotice}</span>
            </div>
          )}

          <FormattedAnswer content={displayedContent} />

          {message.safetyNotice && (
            <WarningCard category="Critical Warning" message={message.safetyNotice} />
          )}

          {message.warning && (
            <WarningCard
              category={message.warning.category}
              title={message.warning.title}
              message={message.warning.message}
            />
          )}

          {/* Task 4: Medical Terminology Explained */}
          {medicalTerms.length > 0 && (
            <div className="rounded-xl border border-verified-border bg-sage-container p-3 space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-forest-ink">
                <BookOpen className="h-3.5 w-3.5" />
                Medical Terms Explained
              </p>
              <div className="grid gap-1.5">
                {medicalTerms.map((item, idx) => (
                  <div key={idx} className="text-xs text-ink-secondary">
                    <span className="font-semibold text-forest-ink">{item.term}:</span>{' '}
                    {item.simple_explanation}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Source Citations */}
          {infoSources.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                {t('supportingReferences')}
              </p>
              {infoSources.map((src, idx) => (
                <SourceCitation
                  key={`${src.source_type}-${idx}`}
                  sourceType={src.source_type}
                  source={src.source_title}
                  section={src.section_name}
                  page={src.page_number}
                  extractionMethod={src.extraction_method}
                  excerpt={src.text}
                  organization={src.organization}
                  url={src.url}
                  sourceCategory={src.source_category}
                  retrievalDate={src.retrieval_date}
                />
              ))}
            </div>
          )}

          {infoSources.length === 0 && legacySources.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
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

          {/* Task 2: Suggested Follow-Up Questions */}
          {isLatest && followUps.length > 0 && onFollowUpClick && (
            <div className="border-t border-sand-border/70 pt-3 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                Suggested Follow-Up Questions
              </p>
              <div className="flex flex-wrap gap-1.5">
                {followUps.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isSending}
                    onClick={() => onFollowUpClick(q)}
                    className="rounded-full border border-verified-border bg-forest-container/70 px-3 py-1 text-xs font-medium text-forest-ink transition hover:bg-forest-container disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
