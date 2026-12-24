import { useEffect, useRef, useState } from 'react';
import { AlertCircle, FileText, Mic, MicOff, Send, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import ChatMessage from './ChatMessage';
import LanguageSelector from './LanguageSelector';
import LoadingSpinner from './LoadingSpinner';

export default function ChatWindow({
  documentName,
  messages,
  language,
  onLanguageChange,
  onSendMessage,
  isSending,
  errorMessage = '',
}) {
  const { t } = useLanguage();
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const bottomRef = useRef(null);

  const speechRecCtor =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleToggleMic = () => {
    if (!speechRecCtor) return;
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const rec = new speechRecCtor();
    const langMap = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN' };
    rec.lang = langMap[language] || 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputValue((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const submitMessage = async (overrideQuestion = null) => {
    const raw = overrideQuestion !== null ? overrideQuestion : inputValue;
    const trimmed = raw.trim();
    if (!trimmed) {
      setValidationError(t('emptyQuestionError'));
      return;
    }
    setValidationError('');
    if (overrideQuestion === null) {
      setInputValue('');
    }

    const succeeded = await onSendMessage(trimmed);
    if (succeeded === false && overrideQuestion === null) {
      setInputValue(trimmed);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!isSending) {
      submitMessage();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isSending) {
        submitMessage();
      }
    }
  };

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[540px] flex-col rounded-xl border border-sand-border bg-surface shadow-sm overflow-hidden">
      {/* Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand-border bg-subtle/60 px-5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest text-white">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-bold text-ink">
              {documentName}
            </h2>
            <p className="text-xs text-ink-subtle">{t('chatHeaderSubtitle')}</p>
          </div>
        </div>

        <LanguageSelector value={language} onChange={onLanguageChange} disabled={isSending} />
      </div>

      {/* Persistent Localized Medical Safety Disclaimer */}
      <div className="flex items-start gap-2 border-b border-caution/30 bg-caution-container/80 px-5 py-2.5 text-xs text-caution-ink">
        <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-caution" />
        <span>{t('medicalDisclaimer')}</span>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto bg-linen/60 p-5 space-y-5">
        {messages.map((msg, idx) => (
          <ChatMessage
            key={msg.id}
            message={msg}
            isLatest={idx === messages.length - 1}
            isSending={isSending}
            onFollowUpClick={(q) => !isSending && submitMessage(q)}
          />
        ))}

        {isSending && (
          <div className="rounded-xl border border-sand-border bg-surface px-4 py-3 shadow-sm w-fit">
            <LoadingSpinner size="sm" label={t('searchingAndTranslating')} />
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-container px-4 py-3 text-sm text-danger-ink">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-danger" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input Area */}
      <form onSubmit={handleFormSubmit} className="border-t border-sand-border bg-surface p-4 space-y-2">
        {validationError && (
          <p className="text-xs font-medium text-danger">{validationError}</p>
        )}
        <div className="flex items-center gap-2.5">
          <input
            id="chat-question-input"
            name="question"
            type="text"
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              if (validationError) setValidationError('');
            }}
            onKeyDown={handleKeyDown}
            placeholder={t('askQuestion')}
            disabled={isSending}
            className="flex-1 rounded-xl border border-sand-border bg-subtle/60 px-4 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-forest focus:bg-surface focus:outline-none focus:ring-2 focus:ring-forest/20"
          />

          {speechRecCtor && (
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={isSending}
              title={isListening ? 'Stop listening' : 'Speak your question'}
              className={`inline-flex items-center justify-center rounded-xl border p-2.5 transition ${
                isListening
                  ? 'border-danger/40 bg-danger-container text-danger animate-pulse'
                  : 'border-sand-border bg-surface text-ink-secondary hover:bg-subtle'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-hover disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{t('send')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
