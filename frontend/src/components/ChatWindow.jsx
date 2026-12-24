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
    <div className="flex h-[calc(100vh-11rem)] min-h-[540px] flex-col rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-bold text-slate-900">
              {documentName}
            </h2>
            <p className="text-xs text-slate-500">{t('chatHeaderSubtitle')}</p>
          </div>
        </div>

        <LanguageSelector value={language} onChange={onLanguageChange} disabled={isSending} />
      </div>

      {/* Persistent Localized Medical Safety Disclaimer */}
      <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50/80 px-5 py-2.5 text-xs text-amber-950">
        <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-amber-700" />
        <span>{t('medicalDisclaimer')}</span>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto bg-slate-50/50 p-5 space-y-5">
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
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm w-fit">
            <LoadingSpinner size="sm" label={t('searchingAndTranslating')} />
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input Area */}
      <form onSubmit={handleFormSubmit} className="border-t border-slate-200 bg-white p-4 space-y-2">
        {validationError && (
          <p className="text-xs font-medium text-rose-600">{validationError}</p>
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
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />

          {speechRecCtor && (
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={isSending}
              title={isListening ? 'Stop listening' : 'Speak your question'}
              className={`inline-flex items-center justify-center rounded-xl border p-2.5 transition ${
                isListening
                  ? 'border-rose-300 bg-rose-50 text-rose-700 animate-pulse'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{t('send')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
