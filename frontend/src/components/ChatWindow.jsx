import { useEffect, useRef, useState } from 'react';
import { AlertCircle, FileText, Loader2, Mic, Send, ShieldCheck, Square } from 'lucide-react';
import { transcribeAudio } from '../services/api';
import { useLanguage } from '../utils/i18n';
import ChatMessage from './ChatMessage';
import LanguageSelector from './LanguageSelector';
import LoadingSpinner from './LoadingSpinner';

const WAVE_BARS = [
  { delay: '0ms', height: 'h-3' },
  { delay: '140ms', height: 'h-4' },
  { delay: '280ms', height: 'h-5' },
  { delay: '180ms', height: 'h-4' },
  { delay: '60ms', height: 'h-3' },
];

function getSpeechErrorMessage(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Please allow mic access in your browser settings.';
    case 'no-speech':
      return 'No speech detected. Try speaking closer to your microphone.';
    case 'audio-capture':
      return 'No microphone found. Please connect a microphone and try again.';
    default:
      return 'Could not capture voice input. Please try again.';
  }
}

export default function ChatWindow({
  documentName,
  messages,
  language,
  onLanguageChange,
  onSendMessage,
  isSending,
  errorMessage = '',
  errorAction = null,
  resetSignal = 0,
  containerClassName = 'h-full min-h-[420px]',
}) {
  const { t } = useLanguage();
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState('');
  const [micError, setMicError] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isHearingSpeech, setIsHearingSpeech] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [micMode, setMicMode] = useState('speech'); // 'speech' | 'recorder'

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const preferRecorderRef = useRef(false);
  const baseInputRef = useRef('');
  const scrollContainerRef = useRef(null);

  const speechRecCtor =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const mediaRecorderSupported =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window.MediaRecorder !== 'undefined';

  useEffect(() => {
    if (resetSignal === 0) return;
    setInputValue('');
    baseInputRef.current = '';
    setValidationError('');
    setMicError('');
    setInterimText('');
  }, [resetSignal]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, isSending]);

  const cleanupMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup errors
        }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup errors
        }
      }
      cleanupMediaStream();
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
      setIsListening(false);
      setIsHearingSpeech(false);
      setInterimText('');
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupMediaStream();
        setIsListening(false);
      }
    } else {
      cleanupMediaStream();
      setIsListening(false);
      setIsHearingSpeech(false);
      setInterimText('');
    }
  };

  const startMediaRecorder = async () => {
    if (!mediaRecorderSupported) {
      setMicError('Voice input is not supported in this browser. Please type your question.');
      return;
    }

    setMicError('');
    setValidationError('');
    setInterimText('');
    setMicMode('recorder');
    baseInputRef.current = inputValue.trim();
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedType = preferredTypes.find((type) =>
        window.MediaRecorder.isTypeSupported?.(type)
      );
      const recorder = supportedType
        ? new window.MediaRecorder(stream, { mimeType: supportedType })
        : new window.MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        cleanupMediaStream();
        setIsListening(false);
        setIsHearingSpeech(false);
        mediaRecorderRef.current = null;

        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        if (chunks.length === 0) {
          setMicError('No audio was recorded. Please try again.');
          return;
        }

        const mimeType = recorder.mimeType || supportedType || 'audio/webm';
        const audioBlob = new Blob(chunks, { type: mimeType });

        setIsTranscribing(true);
        try {
          const result = await transcribeAudio({ audioBlob, language });
          const text = (result?.transcript || '').trim();
          if (!text) {
            setMicError('No clear speech detected. Try speaking closer to your microphone.');
            return;
          }
          const combined = [baseInputRef.current, text].filter(Boolean).join(' ');
          baseInputRef.current = combined;
          setInputValue(combined);
        } catch (err) {
          setMicError(err.message || 'Voice transcription failed. Please type your question.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.onerror = () => {
        cleanupMediaStream();
        setIsListening(false);
        setIsHearingSpeech(false);
        setMicError('Microphone recording failed. Please try again.');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
      setIsHearingSpeech(true);
    } catch (err) {
      cleanupMediaStream();
      setIsListening(false);
      setIsHearingSpeech(false);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setMicError('Microphone permission denied. Please allow mic access in your browser settings.');
      } else if (err?.name === 'NotFoundError') {
        setMicError('No microphone found. Please connect a microphone and try again.');
      } else {
        setMicError('Unable to access the microphone. Please check permissions and try again.');
      }
    }
  };

  const handleToggleMic = () => {
    if (isTranscribing) return;

    if (isListening) {
      stopListening();
      return;
    }

    // If Web Speech API isn't supported or previously returned 'network', use Gemini MediaRecorder fallback
    if (!speechRecCtor || preferRecorderRef.current) {
      startMediaRecorder();
      return;
    }

    setMicError('');
    setValidationError('');
    setInterimText('');
    setMicMode('speech');
    baseInputRef.current = inputValue.trim();

    try {
      const rec = new speechRecCtor();
      const langMap = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN' };
      rec.lang = langMap[language] || 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setIsListening(true);
        setIsHearingSpeech(false);
      };

      rec.onspeechstart = () => {
        setIsHearingSpeech(true);
      };

      rec.onspeechend = () => {
        setIsHearingSpeech(false);
      };

      rec.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript || '';
          if (result.isFinal) {
            finalTranscript += text;
          } else {
            interimTranscript += text;
          }
        }

        if (finalTranscript) {
          const combined = [baseInputRef.current, finalTranscript.trim()].filter(Boolean).join(' ');
          baseInputRef.current = combined;
          setInputValue(combined);
          setInterimText('');
        } else {
          setInterimText(interimTranscript.trim());
          setIsHearingSpeech(Boolean(interimTranscript.trim()));
        }
      };

      rec.onerror = (event) => {
        recognitionRef.current = null;
        setIsListening(false);
        setIsHearingSpeech(false);
        setInterimText('');

        if (event.error === 'network' && mediaRecorderSupported) {
          // Browser blocked Google Speech servers (common in Brave/Edge/firewalls) — switch seamlessly!
          preferRecorderRef.current = true;
          startMediaRecorder();
          return;
        }

        if (event.error !== 'aborted') {
          setMicError(getSpeechErrorMessage(event.error));
        }
      };

      rec.onend = () => {
        setIsListening(false);
        setIsHearingSpeech(false);
        setInterimText('');
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      if (mediaRecorderSupported) {
        preferRecorderRef.current = true;
        startMediaRecorder();
      } else {
        setMicError('Unable to start the microphone. Please check permissions and try again.');
        setIsListening(false);
        setIsHearingSpeech(false);
        setInterimText('');
      }
    }
  };

  const submitMessage = async (overrideQuestion = null) => {
    const raw = overrideQuestion !== null ? overrideQuestion : inputValue;
    const trimmed = raw.trim();
    if (!trimmed) {
      setValidationError(t('emptyQuestionError'));
      return;
    }
    if (isListening) {
      stopListening();
    }
    setValidationError('');
    setMicError('');
    if (overrideQuestion === null) {
      setInputValue('');
      baseInputRef.current = '';
    }

    const succeeded = await onSendMessage(trimmed);
    if (succeeded === false && overrideQuestion === null) {
      setInputValue(trimmed);
      baseInputRef.current = trimmed;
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
    <div className={`flex flex-col rounded-xl border border-sand-border bg-surface shadow-sm overflow-hidden ${containerClassName}`}>
      {/* Chat Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-sand-border bg-subtle/60 px-4 py-2.5">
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
      <div className="flex shrink-0 items-center gap-2 border-b border-caution/30 bg-caution-container/80 px-4 py-2 text-[11px] leading-snug text-caution-ink">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-caution" />
        <span>{t('medicalDisclaimer')}</span>
      </div>

      {/* Messages Area (data-lenis-prevent lets native scrolling work smoothly inside chat) */}
      <div
        ref={scrollContainerRef}
        data-lenis-prevent
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-linen/60 p-4 space-y-3.5"
      >
        {messages.length === 0 && !isSending && !errorMessage && (
          <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-forest-container text-forest">
              <FileText className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-ink">Start a conversation</p>
            <p className="mt-1 max-w-sm text-xs text-ink-subtle">
              Ask a question about <span className="font-medium text-ink-secondary">{documentName}</span> or choose a topic from the sidebar.
            </p>
          </div>
        )}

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
            <div className="min-w-0">
              <p>{errorMessage}</p>
              {errorAction}
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <form onSubmit={handleFormSubmit} autoComplete="off" className="shrink-0 border-t border-sand-border bg-surface p-3 space-y-2">
        {/* Live Listening / Transcribing Waveform Banner */}
        {(isListening || isTranscribing) && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-xl border border-verified-border bg-forest-container px-3.5 py-2"
          >
            <div className="flex items-center gap-3 min-w-0">
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-forest" aria-hidden="true" />
              ) : (
                <div className="flex items-center gap-1 h-5 shrink-0" aria-hidden="true">
                  {WAVE_BARS.map((bar, idx) => (
                    <span
                      key={idx}
                      className={`w-1 rounded-full bg-forest ${bar.height} animate-voice-bar`}
                      style={{
                        animationDelay: bar.delay,
                        animationDuration: isHearingSpeech ? '0.55s' : '1.15s',
                      }}
                    />
                  ))}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-forest-ink">
                  {isTranscribing
                    ? 'Transcribing your voice...'
                    : micMode === 'recorder'
                    ? 'Recording — click Stop when done'
                    : isHearingSpeech
                    ? 'Hearing you...'
                    : 'Listening — speak your question'}
                </p>
                {interimText && !isTranscribing && (
                  <p className="truncate text-[11px] text-ink-secondary italic">
                    “{interimText}”
                  </p>
                )}
              </div>
            </div>

            {isListening && (
              <button
                type="button"
                onClick={stopListening}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-danger/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-danger transition hover:bg-danger-container"
              >
                <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                Stop
              </button>
            )}
          </div>
        )}

        {(validationError || micError) && (
          <p className="text-xs font-medium text-danger">{validationError || micError}</p>
        )}

        <div className="flex items-center gap-2.5">
          <input
            id="chat-question-input"
            name="question"
            type="text"
            autoComplete="off"
            value={isListening && interimText ? `${inputValue}${inputValue ? ' ' : ''}${interimText}` : inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              baseInputRef.current = e.target.value;
              if (validationError) setValidationError('');
              if (micError) setMicError('');
            }}
            onKeyDown={handleKeyDown}
            placeholder={isTranscribing ? 'Transcribing...' : isListening ? 'Listening...' : t('askQuestion')}
            disabled={isSending || isTranscribing}
            className="flex-1 rounded-xl border border-sand-border bg-subtle/60 px-4 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-forest focus:bg-surface focus:outline-none focus:ring-2 focus:ring-forest/20"
          />

          <div className="relative flex items-center justify-center shrink-0">
            {isListening && (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-xl bg-danger/35 animate-mic-ripple"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-xl bg-danger/25 animate-mic-ripple"
                  style={{ animationDelay: '0.55s' }}
                />
              </>
            )}
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={isSending || isTranscribing}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop voice input' : 'Speak your question'}
              title={isListening ? 'Stop listening' : 'Speak your question'}
              className={`relative z-10 inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-200 ${
                isListening
                  ? 'border-danger bg-danger text-white shadow-sm scale-105'
                  : isTranscribing
                  ? 'border-verified-border bg-forest-container text-forest'
                  : 'border-sand-border bg-surface text-ink-secondary hover:border-forest hover:bg-forest-container hover:text-forest'
              }`}
            >
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : isListening ? (
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={isSending || isTranscribing}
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
