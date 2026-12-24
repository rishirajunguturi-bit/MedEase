import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  FileText,
  ListChecks,
  Pill,
  PlusCircle,
} from 'lucide-react';
import ChatWindow from '../components/ChatWindow';
import { askLeaflet, identifyMedicine } from '../services/api';
import { useLanguage } from '../utils/i18n';

const STORAGE_KEY = 'medicine_simplifier_recent_docs';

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
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('doc');
  const { language, setLanguage, t } = useLanguage();

  const [activeDocId, setActiveDocId] = useState(null);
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
  const [errorMessage, setErrorMessage] = useState('');

  const availableSections = [
    { label: t('uses'), question: 'What is this medicine used for?' },
    { label: t('dosageInstructions'), question: 'What are the dosage instructions?' },
    { label: t('possibleSideEffects'), question: 'What are the possible side effects?' },
    { label: t('warningsAndPrecautions'), question: 'What warnings and precautions should I follow?' },
    { label: t('storageInformation'), question: 'How should this medicine be stored?' },
  ];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const docs = JSON.parse(saved);
        const match = docId ? docs.find((d) => d.id === docId) : docs[0];
        if (match?.id && match?.name) {
          setActiveDocId(match.id);
          setDocumentName(match.name);
          setExtractedPages(Array.isArray(match.extractedText) ? match.extractedText : []);
          setMessages([]);
          setErrorMessage('');

          if (match.medicineIdentification) {
            setMedInfo(match.medicineIdentification);
            setConfirmForm({
              medicine_name: match.medicineIdentification.medicine_name || '',
              active_ingredient: match.medicineIdentification.active_ingredient || '',
              strength: match.medicineIdentification.strength || '',
              manufacturer: match.medicineIdentification.manufacturer || '',
            });
          } else {
            identifyMedicine({ documentId: match.id })
              .then((identified) => {
                setMedInfo(identified);
                setConfirmForm({
                  medicine_name: identified.medicine_name || '',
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
  }, [docId]);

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
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setSavingConfirm(false);
    }
  };

  const handleNewConversation = () => {
    setErrorMessage('');
    setMessages(activeDocId ? [] : SAMPLE_MESSAGES);
  };

  const handleSendMessage = async (questionText) => {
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

    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);
    try {
      const response = await askLeaflet({
        documentId: activeDocId,
        question: questionText,
        language,
        topK: 5,
      });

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
          translationNotice: response.translation_notice,
          sources: response.sources || [],
          informationSources: response.information_sources || [],
        },
      ]);
      return true;
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setErrorMessage(err.message || 'Could not generate an answer. Please try again.');
      return false;
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50/60">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Sidebar */}
          <aside className="lg:col-span-4 xl:col-span-3 space-y-5">
            {/* Uploaded Medicine Document Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {t('medicineInformation')}
                </span>
                <Link
                  to="/dashboard"
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  {t('change')}
                </Link>
              </div>

              <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{documentName}</p>
                  <p className="text-xs text-slate-500">
                    {extractedPages.length > 0
                      ? `${extractedPages.length} extracted page(s)`
                      : 'Sample Demo Document'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNewConversation}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-teal-700 bg-white px-4 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-50"
              >
                <PlusCircle className="h-4 w-4" />
                {t('newConversation')}
              </button>
            </div>

            {/* MEDICINE IDENTIFIED Card */}
            {medInfo && (
              <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-800">
                    <Pill className="h-4 w-4 text-teal-700" />
                    {t('medicineIdentified')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingMed((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                  >
                    <Edit3 className="h-3 w-3" />
                    {isEditingMed ? t('cancel') : t('confirmEdit')}
                  </button>
                </div>

                {!isEditingMed ? (
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <p>
                      <span className="font-semibold">Medicine Name:</span>{' '}
                      {medInfo.medicine_name || 'Not identified'}
                    </p>
                    <p>
                      <span className="font-semibold">Active Ingredient:</span>{' '}
                      {medInfo.active_ingredient || 'Not identified'}
                    </p>
                    <p>
                      <span className="font-semibold">Strength:</span>{' '}
                      {medInfo.strength || 'Not specified'}
                    </p>
                    <p>
                      <span className="font-semibold">Manufacturer:</span>{' '}
                      {medInfo.manufacturer || 'Not specified'}
                    </p>

                    {medInfo.needs_confirmation ? (
                      <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 space-y-1.5">
                        <p>{medInfo.confirmation_prompt || 'Please confirm the medicine name.'}</p>
                        <button
                          type="button"
                          onClick={() => setIsEditingMed(true)}
                          className="rounded-md bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800"
                        >
                          Confirm Medicine Details
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 pt-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t('confirmed')}
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleConfirmMedicine} className="space-y-2 text-xs">
                    <input
                      type="text"
                      placeholder="Medicine Name (e.g. Pacimol-500)"
                      value={confirmForm.medicine_name}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, medicine_name: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Active Ingredient (e.g. Paracetamol)"
                      value={confirmForm.active_ingredient}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, active_ingredient: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Strength (e.g. 500 mg)"
                      value={confirmForm.strength}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, strength: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Manufacturer (e.g. Ipca)"
                      value={confirmForm.manufacturer}
                      onChange={(e) =>
                        setConfirmForm((p) => ({ ...p, manufacturer: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={savingConfirm}
                      className="w-full rounded-lg bg-teal-700 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      {savingConfirm ? 'Saving...' : 'Save & Confirm'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Available Information Sections */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <ListChecks className="h-4 w-4 text-teal-700" />
                {t('availableSections')}
              </h3>
              <div className="space-y-1.5">
                {availableSections.map((section) => (
                  <button
                    key={section.question}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleSendMessage(section.question)}
                    className="w-full rounded-lg bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 border border-slate-100 transition hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-800 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {section.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Main Section: Extracted Document Preview + Chat */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-6">
            {extractedPages.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                    <BookOpen className="h-4 w-4 text-teal-700" />
                    {t('extractedPreviewTitle')} ({extractedPages.length} {t('pageNumber')})
                  </h3>
                  <span className="text-xs text-slate-500">{t('originalExtractedText')}</span>
                </div>
                <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
                  {extractedPages.map((p) => (
                    <div
                      key={p.page}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span>
                          {t('pageNumber')} {p.page}
                        </span>
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700 border border-blue-100">
                          {p.method}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                        {p.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <ChatWindow
              documentName={documentName}
              messages={messages}
              language={language}
              onLanguageChange={setLanguage}
              onSendMessage={handleSendMessage}
              isSending={isSending}
              errorMessage={errorMessage}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
