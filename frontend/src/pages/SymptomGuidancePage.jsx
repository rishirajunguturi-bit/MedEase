import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  HeartPulse,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Send,
  ShieldAlert,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { analyzeSymptoms, followUpSymptoms } from '../services/api';
import { useLanguage } from '../utils/i18n';
import { clearSymptomSessionSummaries, saveSymptomSessionSummary } from '../utils/session';

const QUICK_SYMPTOMS = [
  "I'm experiencing a headache and mild fever.",
  'I have a mild fever and cough since yesterday.',
  'I have been experiencing stomach discomfort after meals.',
  'I feel dizzy and tired since this morning.',
];

export default function SymptomGuidancePage() {
  const { language } = useLanguage();
  const [symptomsInput, setSymptomsInput] = useState('');
  const [followUpInput, setFollowUpInput] = useState('');
  const [sessionId, setSessionId] = useState(null);
  const [turns, setTurns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAnalyze = async (textOverride = null) => {
    const text = (textOverride ?? symptomsInput).trim();
    if (!text || loading) return;
    setError('');
    setLoading(true);

    try {
      const res = await analyzeSymptoms({
        symptoms: text,
        language,
        sessionId,
      });
      setSessionId(res.session_id);
      setTurns((prev) => [...prev, { userText: text, guidance: res }]);
      saveSymptomSessionSummary({
        sessionId: res.session_id,
        summary: res.symptom_summary,
        urgencyLevel: res.urgency_level,
      });
      if (!textOverride) setSymptomsInput('');
    } catch (err) {
      setError(err.message || 'Could not analyze symptoms.');
    } finally {
      setLoading(false);
    }
  };

  const handleFollowUp = async (replyOverride = null) => {
    const reply = (replyOverride ?? followUpInput).trim();
    if (!reply || !sessionId || loading) return;
    setError('');
    setLoading(true);

    try {
      const res = await followUpSymptoms({
        sessionId,
        reply,
        language,
      });
      setTurns((prev) => [...prev, { userText: reply, guidance: res }]);
      saveSymptomSessionSummary({
        sessionId: res.session_id,
        summary: res.symptom_summary,
        urgencyLevel: res.urgency_level,
      });
      if (!replyOverride) setFollowUpInput('');
    } catch (err) {
      setError(err.message || 'Could not send follow-up.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSessionId(null);
    setTurns([]);
    setSymptomsInput('');
    setFollowUpInput('');
    setError('');
  };

  const handleClearAll = () => {
    handleReset();
    clearSymptomSessionSummaries();
  };

  const latestGuidance = turns.length > 0 ? turns[turns.length - 1].guidance : null;

  return (
    <div className="min-h-screen bg-linen py-8">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="rounded-2xl border border-sand-border bg-surface p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigoBrand text-white shadow-sm">
              <Stethoscope className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-forest">
                  AI Symptom Guidance
                </h1>
                <span className="rounded-full bg-indigoBrand-container border border-indigoBrand-border px-2.5 py-0.5 text-[11px] font-semibold text-indigoBrand-ink">
                  General Health Education • Separate from Medicine Leaflets
                </span>
              </div>
              <p className="text-sm text-ink-secondary mt-0.5">
                Describe how you feel for general educational health guidance and safety warning signs.
              </p>
            </div>
          </div>

          {turns.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sand-border bg-surface px-3.5 py-2 text-xs font-semibold text-ink-secondary hover:bg-subtle"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                New Session
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-surface px-3.5 py-2 text-xs font-semibold text-danger hover:bg-danger-container"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Conversation
              </button>
            </div>
          )}
        </div>

        {/* Persistent Medical Disclaimer */}
        <div className="rounded-xl border border-caution/30 bg-caution-container px-4 py-3 text-xs text-caution-ink flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 text-caution mt-0.5" />
          <span>
            This section provides general educational health information only. It does not diagnose
            conditions, prescribe medicines, or replace a qualified doctor. In an emergency (such as
            trouble breathing or chest pain), call <strong>112</strong> (in India) or local emergency
            services immediately.
          </span>
        </div>

        {/* Initial Input Area (shown when starting or can start fresh) */}
        {turns.length === 0 && (
          <div className="rounded-2xl border border-sand-border bg-surface p-6 shadow-sm space-y-4">
            <label
              htmlFor="symptoms-textarea"
              className="block text-sm font-semibold text-ink"
            >
              Describe your symptoms
            </label>
            <textarea
              id="symptoms-textarea"
              rows={4}
              value={symptomsInput}
              onChange={(e) => setSymptomsInput(e.target.value)}
              placeholder="Example: I'm experiencing a headache and mild fever since yesterday."
              className="w-full rounded-xl border border-sand-border bg-subtle/50 p-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-forest focus:bg-surface focus:outline-none"
            />

            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wider">
                Quick examples
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_SYMPTOMS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    disabled={loading}
                    onClick={() => handleAnalyze(sample)}
                    className="rounded-full border border-sand-border bg-subtle/60 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-forest hover:bg-forest-container hover:text-forest-ink transition"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={loading || !symptomsInput.trim()}
                onClick={() => handleAnalyze()}
                className="inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-forest-hover disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing Symptoms...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Get General Guidance
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger-container px-4 py-3 text-xs text-danger-ink">
            {error}
          </div>
        )}

        {/* Conversation Turns */}
        {turns.map((turn, idx) => {
          const g = turn.guidance;
          const isUrgent = g.urgency_level === 'urgent';
          return (
            <div key={idx} className="space-y-4">
              {/* User message */}
              <div className="flex justify-end">
                <div className="max-w-xl rounded-2xl bg-forest px-4 py-3 text-sm text-white shadow-sm">
                  {turn.userText}
                </div>
              </div>

              {/* Urgent Escalation Banner */}
              {isUrgent && (
                <div className="rounded-2xl border-2 border-danger bg-danger-container p-5 shadow-sm space-y-2">
                  <div className="flex items-center gap-2 text-danger-ink font-bold text-base">
                    <AlertOctagon className="h-5 w-5 text-danger" />
                    Urgent Medical Attention Recommended
                  </div>
                  <p className="text-sm text-danger-ink leading-relaxed">{g.symptom_summary}</p>
                </div>
              )}

              {/* Structured Guidance Card */}
              <div className="rounded-2xl border border-sand-border bg-surface p-6 shadow-sm space-y-5">
                {!isUrgent && (
                  <p className="text-sm leading-relaxed text-ink">{g.symptom_summary}</p>
                )}

                {g.reported_symptoms?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-ink-subtle">Identified Symptoms:</span>
                    {g.reported_symptoms.map((sym, i) => (
                      <span
                        key={i}
                        className="rounded-full bg-forest-container border border-verified-border px-2.5 py-0.5 text-xs font-medium text-forest-ink"
                      >
                        {sym}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  {/* Possible Explanations */}
                  <div className="rounded-xl border border-sand-border bg-subtle/60 p-4 space-y-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
                      <HeartPulse className="h-4 w-4 text-forest" />
                      Possible Broad Explanations
                    </h3>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-ink-secondary leading-relaxed">
                      {(g.possible_explanations || []).map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  {/* General Self-Care Guidance */}
                  <div className="rounded-xl border border-verified-border bg-sage-container p-4 space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-forest-ink">
                      General Self-Care &amp; Next Steps
                    </h3>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-ink-secondary leading-relaxed">
                      {(g.general_guidance || []).map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Warning Signs */}
                {g.warning_signs?.length > 0 && (
                  <div className="rounded-xl border border-danger/30 bg-danger-container/70 p-4 space-y-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-danger-ink">
                      <AlertTriangle className="h-4 w-4 text-danger" />
                      When to Seek Urgent Medical Care
                    </h3>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-danger-ink">
                      {g.warning_signs.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[11px] text-ink-subtle border-t border-sand-border/70 pt-3">
                  {g.medical_disclaimer}
                </p>
              </div>
            </div>
          );
        })}

        {/* Conversational Follow-up Area */}
        {sessionId && latestGuidance && (
          <div className="rounded-2xl border border-sand-border bg-surface p-5 shadow-sm space-y-3">
            {latestGuidance.follow_up_questions?.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-forest" />
                  Helpful follow-up questions
                </p>
                <div className="flex flex-wrap gap-2">
                  {latestGuidance.follow_up_questions.map((q, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-info-border bg-info-container px-3 py-1.5 text-xs text-info-ink"
                    >
                      {q}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={followUpInput}
                onChange={(e) => setFollowUpInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleFollowUp();
                  }
                }}
                placeholder="Reply with duration, additional symptoms, or follow-up details..."
                className="flex-1 rounded-xl border border-sand-border bg-subtle/50 px-3.5 py-2.5 text-sm text-ink focus:border-forest focus:bg-surface focus:outline-none"
              />
              <button
                type="button"
                disabled={loading || !followUpInput.trim()}
                onClick={() => handleFollowUp()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-hover disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Reply
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
