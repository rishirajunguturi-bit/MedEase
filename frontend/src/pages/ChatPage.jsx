import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Edit3,
  FileText,
  ListChecks,
  MessageSquare,
  Pill,
  PlusCircle,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import ChatWindow from '../components/ChatWindow';
import MedicineOverviewCard from '../components/MedicineOverviewCard';
import PrecautionHighlights from '../components/PrecautionHighlights';
import {
  askLeaflet,
  clearChatHistory,
  getChatHistory,
  getDocumentWarnings,
  getMedicineSummary,
  identifyMedicine,
  restoreDocument,
} from '../services/api';
import { useLanguage } from '../utils/i18n';
import { emitActivityChanged } from '../utils/session';

const STORAGE_KEY = 'medicine_simplifier_recent_docs';

function getOrCreateConversationId(docId) {
  const key = `medease_conv_${docId}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const fresh =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `conv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return `conv-${Date.now()}`;
  }
}

const SAMPLE_MESSAGES = [
  {
    id: 'sample-1-user',
    role: 'user',
    content: 'What is this medicine used for?',
  },
  {
    id: 'sample-1-ai',
    role: 'assistant',
    isSample: true,
    languageCode: 'en',
    content:
      'This medicine is used to help relieve pain and reduce fever, according to the uploaded leaflet.',
    citation: {
      source: 'Original Medicine Leaflet',
      section: 'Uses',
      page: 2,
    },
  },
];

export default function ChatPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('doc');
  const { language, setLanguage, t } = useLanguage();

  const [activeDocId, setActiveDocId] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [documentName, setDocumentName] = useState('Sample Medicine Leaflet.pdf');
  const [extractedPages, setExtractedPages] = useState([]);
  const [medInfo, setMedInfo] = useState(null);
  const [isEditingMed, setIsEditingMed] = useState(false);
  const [confirmForm, setConfirmForm] = useState({
    medicine_name: '',
    active_ingredient: '',
    strength: '',
    manufacturer: '',
  });
  const [savingConfirm, setSavingConfirm] = useState(false);

  const [messages, setMessages] = useState(SAMPLE_MESSAGES);
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resetSignal, setResetSignal] = useState(0);
  const conversationEpochRef = useRef(0);

  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  const [warningsData, setWarningsData] = useState(null);
  const [warningsLoading, setWarningsLoading] = useState(false);
  const [warningsError, setWarningsError] = useState('');
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'overview' | 'warnings' | 'source'

  const availableSections = [
    { label: t('uses'), question: 'What is this medicine used for?' },
    { label: t('dosageInstructions'), question: 'What are the dosage instructions?' },
    { label: t('possibleSideEffects'), question: 'What are the possible side effects?' },
    { label: t('warningsAndPrecautions'), question: 'What warnings and precautions should I follow?' },
    { label: t('storageInformation'), question: 'How should this medicine be stored?' },
  ];

  useEffect(() => {
    let cancelled = false;
    const loadEpoch = ++conversationEpochRef.current;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const docs = JSON.parse(saved);
        const match = docId ? docs.find((d) => d.id === docId) : docs[0];
        if (match?.id && match?.name) {
          const convId = getOrCreateConversationId(match.id);
          setActiveDocId(match.id);
          setConversationId(convId);
          setDocumentName(match.name);
          setExtractedPages(Array.isArray(match.extractedText) ? match.extractedText : []);
          setMessages([]);
          setErrorMessage('');

          getChatHistory(match.id, convId)
            .then((hist) => {
              if (cancelled || conversationEpochRef.current !== loadEpoch) return;
              const past = (hist?.messages || []).flatMap((m) => [
                {
                  id: `${m.message_id}-q`,
                  role: 'user',
                  content: m.question,
                },
                {
                  id: `${m.message_id}-a`,
                  role: 'assistant',
                  languageCode: m.language || 'en',
                  answerStatus: m.safety_triggered
                    ? 'safety_blocked'
                    : m.insufficient_info
                    ? 'insufficient_context'
                    : 'success',
                  safetyNotice: m.structured_answer?.important_warnings || null,
                  content: m.structured_answer?.simple_explanation || '',
                  informationSources: (m.citations || []).map((c) => ({
                    source_type: c.original_text?.startsWith('http') ? 'external' : 'leaflet',
                    source_title: c.section_name || 'Uploaded Medicine Leaflet',
                    page_number: c.page_number,
                    text: c.original_text?.startsWith('http') ? null : c.original_text,
                    url: c.original_text?.startsWith('http') ? c.original_text : null,
                  })),
                },
              ]);
              if (past.length > 0) {
                setMessages(past);
              }
            })
            .catch(() => {});

          if (match.medicineIdentification) {
            setMedInfo(match.medicineIdentification);
            setConfirmForm({
              medicine_name:
                match.medicineIdentification.brand_name ||
                match.medicineIdentification.medicine_name ||
                '',
              active_ingredient: match.medicineIdentification.active_ingredient || '',
              strength: match.medicineIdentification.strength || '',
              manufacturer: match.medicineIdentification.manufacturer || '',
            });
          } else {
            identifyMedicine({ documentId: match.id })
              .then((identified) => {
                if (cancelled) return;
                setMedInfo(identified);
                setConfirmForm({
                  medicine_name: identified.brand_name || identified.medicine_name || '',
                  active_ingredient: identified.active_ingredient || '',
                  strength: identified.strength || '',
                  manufacturer: identified.manufacturer || '',
                });
              })
              .catch(() => {});
          }
        }
      }
    } catch {
      // Ignore localStorage parse errors
    }
    return () => {
      cancelled = true;
    };
  }, [docId]);

  const loadMedicineIntelligence = async (targetDocId, targetLang) => {
    if (!targetDocId) return;
    setSummaryLoading(true);
    setSummaryError('');
    setWarningsLoading(true);
    setWarningsError('');

    try {
      const sumRes = await getMedicineSummary({ documentId: targetDocId, language: targetLang });
      setSummaryData(sumRes);
    } catch (err) {
      if (/not found/i.test(err?.message || '') && (await tryAutoRestore())) {
        try {
          const sumRes = await getMedicineSummary({ documentId: targetDocId, language: targetLang });
          setSummaryData(sumRes);
        } catch (retryErr) {
          setSummaryError(retryErr.message || 'Could not load medicine summary.');
        }
      } else {
        setSummaryError(err.message || 'Could not load medicine summary.');
      }
    } finally {
      setSummaryLoading(false);
    }

    try {
      const warnRes = await getDocumentWarnings({ documentId: targetDocId, language: targetLang });
      setWarningsData(warnRes);
    } catch (err) {
      if (/not found/i.test(err?.message || '') && (await tryAutoRestore())) {
        try {
          const warnRes = await getDocumentWarnings({ documentId: targetDocId, language: targetLang });
          setWarningsData(warnRes);
        } catch (retryErr) {
          setWarningsError(retryErr.message || 'Could not extract warnings.');
        }
      } else {
        setWarningsError(err.message || 'Could not extract warnings.');
      }
    } finally {
      setWarningsLoading(false);
    }
  };

  useEffect(() => {
    if (activeDocId) {
      loadMedicineIntelligence(activeDocId, language);
    }
  }, [activeDocId, language]);

  const handleConfirmMedicine = async (e) => {
    e.preventDefault();
    if (!activeDocId) return;
    setSavingConfirm(true);
    try {
      const updated = await identifyMedicine({
        documentId: activeDocId,
        confirmedMedicineName: confirmForm.medicine_name,
        confirmedActiveIngredient: confirmForm.active_ingredient,
        confirmedStrength: confirmForm.strength,
        confirmedManufacturer: confirmForm.manufacturer,
      });
      setMedInfo(updated);
      setIsEditingMed(false);

      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      const next = saved.map((d) =>
        d.id === activeDocId ? { ...d, medicineIdentification: updated } : d
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      loadMedicineIntelligence(activeDocId, language);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setSavingConfirm(false);
    }
  };

  const handleNewConversation = () => {
    conversationEpochRef.current += 1;
    setErrorMessage('');
    setIsSending(false);
    setActiveTab('chat');
    setResetSignal((n) => n + 1);
    if (!activeDocId) {
      setMessages(SAMPLE_MESSAGES);
      return;
    }
    const fresh =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `conv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      sessionStorage.setItem(`medease_conv_${activeDocId}`, fresh);
    } catch {
      // Ignore sessionStorage errors
    }
    setConversationId(fresh);
    setMessages([]);
  };

  const handleClearConversation = async () => {
    if (isClearing) return;
    conversationEpochRef.current += 1;
    setErrorMessage('');
    setIsSending(false);
    setActiveTab('chat');

    if (!activeDocId || !conversationId) {
      setMessages(activeDocId ? [] : SAMPLE_MESSAGES);
      setResetSignal((n) => n + 1);
      return;
    }

    setIsClearing(true);
    try {
      await clearChatHistory(conversationId, activeDocId);
      setMessages([]);
      setResetSignal((n) => n + 1);
      emitActivityChanged();
    } catch (err) {
      setErrorMessage(err.message || 'Could not clear conversation history. Please try again.');
    } finally {
      setIsClearing(false);
    }
  };

  const handleRemoveStaleDocument = () => {
    if (!activeDocId) {
      navigate('/dashboard');
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      const next = saved.filter((d) => d.id !== activeDocId);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      sessionStorage.removeItem(`medease_conv_${activeDocId}`);
      emitActivityChanged();
    } catch {
      // Ignore storage errors
    }
    navigate('/dashboard');
  };

  const isMissingIndexError = /faiss index not found|processed chunks not found|document not found/i.test(
    errorMessage
  );

  const tryAutoRestore = async () => {
    if (!activeDocId || extractedPages.length === 0) return false;
    try {
      await restoreDocument({
        documentId: activeDocId,
        filename: documentName,
        extractedText: extractedPages,
        medicineIdentification: medInfo,
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleSendMessage = async (questionText) => {
    const sendEpoch = conversationEpochRef.current;
    setErrorMessage('');
    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: questionText,
    };

    if (!activeDocId) {
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `notice-${Date.now()}`,
          role: 'assistant',
          languageCode: 'en',
          content:
            'No uploaded medicine leaflet is selected. Please upload a PDF or image on the Dashboard first to ask questions.',
        },
      ]);
      return true;
    }

    // Build recent history pairs for context-aware follow-up resolution
    const recentTurns = [];
    for (let i = 0; i < messages.length - 1; i++) {
      if (messages[i].role === 'user' && messages[i + 1].role === 'assistant') {
        recentTurns.push({
          question: messages[i].content,
          answer: messages[i + 1].content,
        });
      }
    }

    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);
    try {
      let response;
      try {
        response = await askLeaflet({
          documentId: activeDocId,
          conversationId,
          question: questionText,
          language,
          topK: 5,
          conversationHistory: recentTurns.slice(-4),
        });
      } catch (firstErr) {
        const msg = firstErr?.message || '';
        if (/faiss index not found|processed chunks not found|document.*not found/i.test(msg)) {
          const restored = await tryAutoRestore();
          if (restored) {
            response = await askLeaflet({
              documentId: activeDocId,
              conversationId,
              question: questionText,
              language,
              topK: 5,
              conversationHistory: recentTurns.slice(-4),
            });
          } else {
            throw firstErr;
          }
        } else {
          throw firstErr;
        }
      }

      if (conversationEpochRef.current !== sendEpoch) {
        return true;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          languageCode: response.language,
          language: response.language_name,
          answerStatus: response.answer_status,
          sourceOrigin: response.source_origin,
          content: response.answer,
          englishAnswer: response.english_answer || response.answer,
          safetyNotice: response.safety_notice || null,
          medicalTerms: response.medical_terms || [],
          followUpQuestions: response.follow_up_questions || [],
          translationNotice: response.translation_notice,
          sources: response.sources || [],
          informationSources: response.information_sources || [],
        },
      ]);
      emitActivityChanged();
      return true;
    } catch (err) {
      if (conversationEpochRef.current !== sendEpoch) {
        return false;
      }
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setErrorMessage(err.message || 'Could not generate an answer. Please try again.');
      return false;
    } finally {
      if (conversationEpochRef.current === sendEpoch) {
        setIsSending(false);
      }
    }
  };

  const warningCount = (() => {
    const raw = warningsData?.warnings || [];
    const seen = new Set();
    for (const w of raw) {
      const key = `${(w.category || '').trim().toLowerCase()}::${(w.simplified_explanation || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')}`;
      seen.add(key);
    }
    return seen.size;
  })();

  const handleQuickSectionClick = (question) => {
    setActiveTab('chat');
    handleSendMessage(question);
  };

  return (
    <div className="bg-linen lg:h-screen lg:overflow-hidden flex flex-col">
      <div className="mx-auto w-full max-w-7xl flex-1 min-h-0 px-4 py-3 sm:px-6 lg:px-6 lg:py-3.5">
        <div className="grid gap-3.5 lg:grid-cols-12 h-full min-h-0">
          {/* Left Compact Sidebar */}
          <aside
            data-lenis-prevent
            className="lg:col-span-4 xl:col-span-3 flex flex-col gap-3 min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1"
          >
            {/* Uploaded Medicine Document Card */}
            <div className="rounded-xl border border-sand-border bg-surface p-3.5 shadow-sm space-y-2.5 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  {t('medicineInformation')}
                </span>
                <Link
                  to="/dashboard"
                  className="text-xs font-semibold text-forest hover:underline"
                >
                  {t('change')}
                </Link>
              </div>

              <div className="flex items-center gap-2.5 rounded-lg border border-sand-border bg-subtle/60 p-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-container text-forest">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">{documentName}</p>
                  <p className="text-[11px] text-ink-subtle">
                    {extractedPages.length > 0
                      ? `${extractedPages.length} extracted page(s)`
                      : 'Sample Demo Document'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleNewConversation}
                  disabled={isClearing}
                  className="flex items-center justify-center gap-1 rounded-lg border border-forest bg-surface px-2 py-1.5 text-[11px] font-semibold leading-tight text-forest transition hover:bg-forest-container disabled:opacity-50"
                >
                  <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('newConversation')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearConversation}
                  disabled={isClearing}
                  className="flex items-center justify-center gap-1 rounded-lg border border-sand-border bg-surface px-2 py-1.5 text-[11px] font-semibold leading-tight text-ink-secondary transition hover:border-danger/30 hover:bg-danger-container hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{isClearing ? 'Clearing...' : 'Clear'}</span>
                </button>
              </div>
            </div>

            {/* MEDICINE IDENTIFIED Card */}
            {medInfo && (
              <div className="rounded-xl border border-verified-border bg-surface p-3.5 shadow-sm space-y-2.5 shrink-0">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-forest-ink">
                    <Pill className="h-3.5 w-3.5 text-forest" />
                    {t('medicineIdentified')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingMed((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-forest hover:underline"
                  >
                    <Edit3 className="h-3 w-3" />
                    {isEditingMed ? t('cancel') : t('confirmEdit')}
                  </button>
                </div>

                {!isEditingMed ? (
                  <div className="space-y-1 text-[11px] leading-snug text-ink-secondary">
                    <p>
                      <span className="font-semibold text-ink">Brand:</span>{' '}
                      {medInfo.brand_name || medInfo.medicine_name || 'Not identified'}
                    </p>
                    <p>
                      <span className="font-semibold text-ink">Active:</span>{' '}
                      {medInfo.active_ingredient || 'Not identified'}
                    </p>
                    {Array.isArray(medInfo.combination_ingredients) &&
                      medInfo.combination_ingredients.length > 1 && (
                        <p>
                          <span className="font-semibold text-ink">Combo:</span>{' '}
                          {medInfo.combination_ingredients.join(' + ')}
                        </p>
                      )}
                    <p>
                      <span className="font-semibold text-ink">Strength:</span>{' '}
                      {medInfo.strength || 'Not specified'}
                    </p>
                    <p>
                      <span className="font-semibold text-ink">Form:</span>{' '}
                      {medInfo.dosage_form || 'Not specified'}
                    </p>
                    <p>
                      <span className="font-semibold text-ink">Mfr:</span>{' '}
                      {medInfo.manufacturer || 'Not specified'}
                    </p>

                    {medInfo.needs_confirmation ? (
                      <div className="mt-1.5 rounded-lg border border-caution/30 bg-caution-container p-2 text-[11px] text-caution-ink space-y-1.5">
                        <p>{medInfo.confirmation_prompt || 'Please confirm the medicine name.'}</p>
                        <button
                          type="button"
                          onClick={() => setIsEditingMed(true)}
                          className="rounded-md bg-caution px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                        >
                          Confirm Details
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-verified pt-0.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t('confirmed')}
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleConfirmMedicine} className="space-y-1.5 text-xs">
                    <input
                      type="text"
                      placeholder="Brand Name (e.g. Pacimol-500)"
                      value={confirmForm.medicine_name}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, medicine_name: e.target.value }))
                      }
                      className="w-full rounded-lg border border-sand-border bg-subtle/50 px-2.5 py-1.5 text-xs text-ink focus:border-forest focus:bg-surface focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Active Ingredient (e.g. Paracetamol)"
                      value={confirmForm.active_ingredient}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, active_ingredient: e.target.value }))
                      }
                      className="w-full rounded-lg border border-sand-border bg-subtle/50 px-2.5 py-1.5 text-xs text-ink focus:border-forest focus:bg-surface focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Strength (e.g. 500 mg)"
                      value={confirmForm.strength}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, strength: e.target.value }))
                      }
                      className="w-full rounded-lg border border-sand-border bg-subtle/50 px-2.5 py-1.5 text-xs text-ink focus:border-forest focus:bg-surface focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Manufacturer (e.g. Ipca)"
                      value={confirmForm.manufacturer}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, manufacturer: e.target.value }))
                      }
                      className="w-full rounded-lg border border-sand-border bg-subtle/50 px-2.5 py-1.5 text-xs text-ink focus:border-forest focus:bg-surface focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingConfirm}
                      className="w-full rounded-lg bg-forest py-1.5 text-xs font-semibold text-white hover:bg-forest-hover disabled:opacity-50"
                    >
                      {savingConfirm ? 'Saving...' : 'Save & Confirm'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Available Information Sections */}
            <div className="rounded-xl border border-sand-border bg-surface p-3.5 shadow-sm space-y-2 shrink-0">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                <ListChecks className="h-3.5 w-3.5 text-forest" />
                {t('availableSections')}
              </h3>
              <div className="space-y-1">
                {availableSections.map((section) => (
                  <button
                    key={section.question}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleQuickSectionClick(section.question)}
                    className="w-full rounded-lg bg-subtle/60 px-2.5 py-1.5 text-left text-[11px] font-medium text-ink-secondary border border-sand-border/70 transition hover:border-forest hover:bg-forest-container/60 hover:text-forest-ink disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {section.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Main Section: Single-Viewport Tabbed Workspace (Chat Default!) */}
          <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-2.5 min-h-0 h-full">
            {/* Compact Tab Bar */}
            {(activeDocId || extractedPages.length > 0) && (
              <div
                role="tablist"
                aria-label="Workspace views"
                className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border border-sand-border bg-surface p-1.5 shadow-sm"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'chat'}
                  onClick={() => setActiveTab('chat')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'chat'
                      ? 'bg-forest text-white shadow-sm'
                      : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Chat
                </button>

                {activeDocId && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'overview'}
                    onClick={() => setActiveTab('overview')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activeTab === 'overview'
                        ? 'bg-forest text-white shadow-sm'
                        : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                    Overview
                  </button>
                )}

                {activeDocId && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'warnings'}
                    onClick={() => setActiveTab('warnings')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activeTab === 'warnings'
                        ? 'bg-forest text-white shadow-sm'
                        : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Precautions
                    {warningCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                          activeTab === 'warnings'
                            ? 'bg-white/20 text-white'
                            : 'bg-caution-container text-caution-ink'
                        }`}
                      >
                        {warningCount}
                      </span>
                    )}
                  </button>
                )}

                {extractedPages.length > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'source'}
                    onClick={() => setActiveTab('source')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      activeTab === 'source'
                        ? 'bg-forest text-white shadow-sm'
                        : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Source Text ({extractedPages.length})
                  </button>
                )}
              </div>
            )}

            {/* Active Panel (fills remaining viewport cleanly) */}
            <div className="flex-1 min-h-0">
              {activeTab === 'chat' && (
                <ChatWindow
                  documentName={documentName}
                  messages={messages}
                  language={language}
                  onLanguageChange={setLanguage}
                  onSendMessage={handleSendMessage}
                  isSending={isSending}
                  errorMessage={errorMessage}
                  errorAction={
                    isMissingIndexError ? (
                      <button
                        type="button"
                        onClick={handleRemoveStaleDocument}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
                      >
                        Remove &amp; Re-upload
                      </button>
                    ) : null
                  }
                  resetSignal={resetSignal}
                  containerClassName="h-full min-h-[460px] lg:min-h-0"
                />
              )}

              {activeTab === 'overview' && activeDocId && (
                <div
                  data-lenis-prevent
                  className="h-full overflow-y-auto overscroll-contain pr-1 space-y-4"
                >
                  <MedicineOverviewCard
                    summaryData={summaryData}
                    loading={summaryLoading}
                    error={summaryError}
                    onRetry={() => loadMedicineIntelligence(activeDocId, language)}
                    onRequestConfirm={() => setIsEditingMed(true)}
                  />
                </div>
              )}

              {activeTab === 'warnings' && activeDocId && (
                <div
                  data-lenis-prevent
                  className="h-full overflow-y-auto overscroll-contain pr-1 space-y-4"
                >
                  <PrecautionHighlights
                    warningsData={warningsData}
                    loading={warningsLoading}
                    error={warningsError}
                    onRetry={() => loadMedicineIntelligence(activeDocId, language)}
                  />
                </div>
              )}

              {activeTab === 'source' && extractedPages.length > 0 && (
                <div
                  data-lenis-prevent
                  className="h-full overflow-y-auto overscroll-contain rounded-xl border border-sand-border bg-surface p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-sand-border/70 pb-2.5">
                    <h2 className="flex items-center gap-2 font-display text-sm font-bold text-ink">
                      <BookOpen className="h-4 w-4 text-forest" aria-hidden="true" />
                      Extracted Document Text ({extractedPages.length} {t('pageNumber')})
                    </h2>
                    <span className="text-[11px] text-ink-subtle">
                      Click a page to expand
                    </span>
                  </div>
                  {extractedPages.map((p) => {
                    const wordCount = (p.text || '').trim().split(/\s+/).filter(Boolean).length;
                    return (
                      <details
                        key={p.page}
                        className="group rounded-lg border border-sand-border bg-subtle/60 overflow-hidden"
                      >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold text-ink hover:bg-subtle transition select-none">
                          <div className="flex items-center gap-2">
                            <ChevronDown
                              className="h-4 w-4 text-ink-subtle transition-transform duration-200 group-open:rotate-180"
                              aria-hidden="true"
                            />
                            <span>
                              {t('pageNumber')} {p.page}
                            </span>
                            <span className="text-[11px] font-normal text-ink-subtle">
                              ({wordCount} words)
                            </span>
                          </div>
                          <span className="rounded bg-info-container px-2 py-0.5 text-[10px] font-semibold text-info-ink border border-info-border">
                            {p.method}
                          </span>
                        </summary>
                        <div className="border-t border-sand-border/70 bg-surface px-3.5 py-3">
                          <p className="text-xs leading-relaxed text-ink-secondary whitespace-pre-line font-sans">
                            {p.text}
                          </p>
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
