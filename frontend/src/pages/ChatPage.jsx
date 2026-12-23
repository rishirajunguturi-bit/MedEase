import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, FileText, ListChecks, PlusCircle } from 'lucide-react';
import ChatWindow from '../components/ChatWindow';
import WarningCard from '../components/WarningCard';
import { askLeaflet } from '../services/api';

const STORAGE_KEY = 'medicine_simplifier_recent_docs';

const AVAILABLE_SECTIONS = [
  'Uses',
  'Dosage Instructions',
  'Possible Side Effects',
  'Warnings & Precautions',
  'Storage Information',
];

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
    language: 'English',
    content:
      'This medicine is used to help relieve pain and reduce fever, according to the uploaded leaflet.',
    citation: {
      source: 'Original Medicine Leaflet',
      section: 'Uses',
      page: 2,
    },
  },
  {
    id: 'sample-2-user',
    role: 'user',
    content: 'What are the possible side effects?',
  },
  {
    id: 'sample-2-ai',
    role: 'assistant',
    isSample: true,
    language: 'English',
    content:
      'Some possible side effects are mentioned in the leaflet. These may include nausea, skin reactions or allergic reactions. Please refer to the original leaflet for the complete list.',
    citation: {
      source: 'Original Medicine Leaflet',
      section: 'Possible Side Effects',
      page: 4,
    },
  },
];

export default function ChatPage() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('doc');

  const [activeDocId, setActiveDocId] = useState(null);
  const [documentName, setDocumentName] = useState('Sample Medicine Leaflet.pdf');
  const [extractedPages, setExtractedPages] = useState([]);
  const [messages, setMessages] = useState(SAMPLE_MESSAGES);
  const [language, setLanguage] = useState('English');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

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
        }
      }
    } catch {
      // Ignore localStorage parse errors
    }
  }, [docId]);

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
    setMessages((prev) => [...prev, userMsg]);

    if (!activeDocId) {
      setMessages((prev) => [
        ...prev,
        {
          id: `notice-${Date.now()}`,
          role: 'assistant',
          content:
            'No uploaded medicine leaflet is selected. Please upload a PDF or image on the Dashboard first to ask questions.',
        },
      ]);
      return;
    }

    setIsSending(true);
    try {
      const response = await askLeaflet({
        documentId: activeDocId,
        question: questionText,
        topK: 5,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          language: 'English',
          answerStatus: response.answer_status,
          content: response.answer,
          sources: response.sources || [],
        },
      ]);
    } catch (err) {
      setErrorMessage(err.message || 'Could not generate an answer. Please try again.');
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
                  Uploaded Medicine Document
                </span>
                <Link
                  to="/dashboard"
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Change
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
                New conversation
              </button>
            </div>

            {/* Available Information Sections */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <ListChecks className="h-4 w-4 text-teal-700" />
                Available Information Sections
              </h3>
              <ul className="space-y-1.5">
                {AVAILABLE_SECTIONS.map((section) => (
                  <li
                    key={section}
                    className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-100"
                  >
                    {section}
                  </li>
                ))}
              </ul>
            </div>

            {/* Warning Card Presentation Categories */}
            <div className="space-y-2.5">
              <WarningCard
                category="Critical Warning"
                message="Seek urgent medical attention for severe allergic reactions or breathing trouble."
              />
              <WarningCard
                category="Caution"
                message="Answers are grounded strictly in your uploaded leaflet passages."
              />
              <WarningCard
                category="General Information"
                message="Click any source citation below an answer to inspect the original leaflet text."
              />
            </div>
          </aside>

          {/* Main Section: Extracted Document Preview + Chat */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-6">
            {extractedPages.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                    <BookOpen className="h-4 w-4 text-teal-700" />
                    Extracted Leaflet Text Preview ({extractedPages.length} page
                    {extractedPages.length > 1 ? 's' : ''})
                  </h3>
                  <span className="text-xs text-slate-500">Original extracted text</span>
                </div>
                <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
                  {extractedPages.map((p) => (
                    <div
                      key={p.page}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span>Page {p.page}</span>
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
