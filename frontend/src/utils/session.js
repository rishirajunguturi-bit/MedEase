const VISITOR_ID_KEY = 'medease_anonymous_visitor_id';
const SYMPTOM_SESSIONS_KEY = 'medease_symptom_sessions';
export const RECENT_DOCS_KEY = 'medicine_simplifier_recent_docs';
export const ACTIVITY_CHANGED_EVENT = 'medease:activity-changed';

export function emitActivityChanged() {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(ACTIVITY_CHANGED_EVENT));
    }
  } catch {
    // Ignore event dispatch errors
  }
}

export function getAnonymousVisitorId() {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing) return existing;
    const fresh =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `anon_${crypto.randomUUID()}`
        : `anon_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(VISITOR_ID_KEY, fresh);
    return fresh;
  } catch {
    return 'anon_browser_session';
  }
}

export function getSymptomSessionSummaries() {
  try {
    const raw = sessionStorage.getItem(SYMPTOM_SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSymptomSessionSummary({ sessionId, summary, urgencyLevel }) {
  if (!sessionId) return;
  try {
    const existing = getSymptomSessionSummaries();
    const entry = {
      sessionId,
      summary: (summary || 'Symptom guidance session').slice(0, 120),
      urgencyLevel: urgencyLevel || 'low',
      updatedAt: new Date().toLocaleString(),
    };
    const next = [entry, ...existing.filter((s) => s.sessionId !== sessionId)].slice(0, 8);
    sessionStorage.setItem(SYMPTOM_SESSIONS_KEY, JSON.stringify(next));
    emitActivityChanged();
  } catch {
    // Ignore storage errors
  }
}

export function clearSymptomSessionSummaries() {
  try {
    sessionStorage.removeItem(SYMPTOM_SESSIONS_KEY);
    emitActivityChanged();
  } catch {
    // Ignore storage errors
  }
}
