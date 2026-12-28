import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  Clock,
  GitCompare,
  History,
  Info,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Pill,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react';
import { getChatHistory } from '../services/api';
import { useLanguage } from '../utils/i18n';
import {
  ACTIVITY_CHANGED_EVENT,
  getSymptomSessionSummaries,
  RECENT_DOCS_KEY,
} from '../utils/session';
import LanguageSelector from './LanguageSelector';

export default function Navbar({ expanded = false, onExpandChange }) {
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [recentChats, setRecentChats] = useState([]);
  const [recentSymptoms, setRecentSymptoms] = useState([]);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let cancelled = false;

    const loadRecentActivity = () => {
      let localDocs = [];
      try {
        const saved = localStorage.getItem(RECENT_DOCS_KEY);
        localDocs = saved ? JSON.parse(saved) : [];
      } catch {
        localDocs = [];
      }

      setRecentSymptoms(getSymptomSessionSummaries().slice(0, 2));

      if (localDocs.length > 0) {
        Promise.all(
          localDocs.slice(0, 4).map((d) =>
            getChatHistory(d.id)
              .then((res) => res?.messages || [])
              .catch(() => [])
          )
        ).then((results) => {
          if (cancelled) return;
          const flat = results.flat();
          const seen = new Set();
          const unique = [];
          for (const m of flat.sort(
            (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
          )) {
            const cid = m.conversation_id || m.document_id;
            if (!seen.has(cid)) {
              seen.add(cid);
              unique.push(m);
            }
          }
          setRecentChats(unique.slice(0, 2));
        });
      } else {
        setRecentChats([]);
      }
    };

    loadRecentActivity();
    window.addEventListener(ACTIVITY_CHANGED_EVENT, loadRecentActivity);
    return () => {
      cancelled = true;
      window.removeEventListener(ACTIVITY_CHANGED_EVENT, loadRecentActivity);
    };
  }, [location.pathname]);

  const navItems = [
    {
      label: t('dashboard'),
      to: '/dashboard',
      icon: LayoutDashboard,
      match: (p) => p === '/dashboard',
    },
    {
      label: t('askMedEase'),
      to: '/chat',
      icon: MessageSquare,
      match: (p) => p === '/chat',
    },
    {
      label: t('symptomGuidance'),
      to: '/symptoms',
      icon: Stethoscope,
      match: (p) => p === '/symptoms',
    },
    {
      label: t('medicineComparison'),
      to: '/compare',
      icon: GitCompare,
      match: (p) => p === '/compare',
    },
    {
      label: t('chatHistory'),
      to: '/history',
      icon: History,
      match: (p) => p === '/history',
    },
  ];

  const renderSidebarContent = (isMobile = false) => {
    const isExpanded = isMobile || expanded;
    const hasActivity = recentChats.length > 0 || recentSymptoms.length > 0;

    return (
      <div className="flex h-full flex-col justify-between px-3 py-5 gap-4">
        <div className="flex flex-col min-h-0 flex-1 space-y-5">
          {/* Brand Header */}
          <div className="flex items-center justify-between px-1 shrink-0">
            <Link
              to="/"
              onClick={() => isMobile && setMobileOpen(false)}
              className="flex items-center gap-3 min-w-0 text-ink transition-opacity hover:opacity-90"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-white shadow-sm">
                <Pill className="h-5 w-5" aria-hidden="true" />
              </div>
              <div
                className={`leading-tight whitespace-nowrap transition-all duration-[250ms] overflow-hidden ${
                  isExpanded ? 'opacity-100 w-auto' : 'opacity-0 w-0'
                }`}
              >
                <span className="block font-display text-lg font-bold tracking-tight text-forest">
                  MedEase
                </span>
                <span className="block text-[11px] font-medium text-ink-subtle">
                  {t('leafletAssistant')}
                </span>
              </div>
            </Link>

            {isMobile && (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-ink-secondary hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Vertical Navigation Links */}
          <nav
            aria-label={isMobile ? 'Mobile navigation' : 'Primary navigation'}
            className="space-y-1.5 shrink-0"
          >
            {navItems.map((item) => {
              const active = item.match(location.pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={!isExpanded ? item.label : undefined}
                  onClick={() => isMobile && setMobileOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors duration-150 ${
                    isExpanded ? 'gap-3 px-3' : 'justify-center px-2'
                  } ${
                    active
                      ? 'bg-forest-container text-forest font-semibold hover:bg-forest hover:text-white'
                      : 'text-ink hover:bg-forest hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 transition-colors duration-150 ${
                      active
                        ? 'text-forest group-hover:text-white'
                        : 'text-ink-secondary group-hover:text-white'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`truncate whitespace-nowrap transition-all duration-[250ms] ${
                      isExpanded ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Recent AI & Symptom Activity (moved from Dashboard) */}
          <div className="border-t border-sand-border pt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain" data-lenis-prevent>
            {isExpanded ? (
              <div className="space-y-2 px-1">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
                  <Activity className="h-3.5 w-3.5 text-terracotta shrink-0" aria-hidden="true" />
                  Recent Activity
                </p>

                {!hasActivity ? (
                  <p className="text-[11px] leading-snug text-ink-subtle px-1">
                    No recent chats or symptom sessions yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {recentChats.map((c) => (
                      <Link
                        key={c.conversation_id || c.message_id}
                        to={`/chat?doc=${encodeURIComponent(c.document_id)}`}
                        onClick={() => isMobile && setMobileOpen(false)}
                        className="block rounded-lg border border-sand-border bg-surface/90 px-2.5 py-2 transition hover:border-forest"
                      >
                        <p className="truncate text-[11px] font-semibold text-ink">
                          {c.question}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-[10px] text-ink-subtle">
                          <Clock className="h-2.5 w-2.5 text-terracotta shrink-0" aria-hidden="true" />
                          Medicine Q&amp;A
                        </p>
                      </Link>
                    ))}
                    {recentSymptoms.map((s) => (
                      <Link
                        key={s.sessionId}
                        to="/symptoms"
                        onClick={() => isMobile && setMobileOpen(false)}
                        className="block rounded-lg border border-info-border bg-info-container/50 px-2.5 py-2 transition hover:border-info"
                      >
                        <p className="truncate text-[11px] font-semibold text-ink">{s.summary}</p>
                        <p className="mt-0.5 text-[10px] text-info-ink">Symptom Guidance</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/history"
                title="Recent AI & Symptom Activity"
                className="flex justify-center"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sand-border bg-surface text-terracotta hover:border-terracotta transition">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </div>
              </Link>
            )}
          </div>
        </div>

        {/* Sidebar Footer Links: About Us & Privacy Policy */}
        <div className="border-t border-sand-border pt-3 space-y-1 shrink-0">
          <Link
            to="/about"
            title={!isExpanded ? 'About Us' : undefined}
            onClick={() => isMobile && setMobileOpen(false)}
            className={`group flex items-center rounded-lg py-2 text-xs font-medium transition-colors ${
              isExpanded ? 'gap-2.5 px-3' : 'justify-center px-2'
            } ${
              location.pathname === '/about'
                ? 'bg-forest-container text-forest font-semibold'
                : 'text-ink-secondary hover:bg-subtle hover:text-ink'
            }`}
          >
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span
              className={`truncate whitespace-nowrap transition-all duration-[250ms] ${
                isExpanded ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'
              }`}
            >
              About Us
            </span>
          </Link>

          <Link
            to="/privacy"
            title={!isExpanded ? 'Privacy Policy' : undefined}
            onClick={() => isMobile && setMobileOpen(false)}
            className={`group flex items-center rounded-lg py-2 text-xs font-medium transition-colors ${
              isExpanded ? 'gap-2.5 px-3' : 'justify-center px-2'
            } ${
              location.pathname === '/privacy'
                ? 'bg-forest-container text-forest font-semibold'
                : 'text-ink-secondary hover:bg-subtle hover:text-ink'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span
              className={`truncate whitespace-nowrap transition-all duration-[250ms] ${
                isExpanded ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'
              }`}
            >
              Privacy Policy
            </span>
          </Link>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Hover-Expandable Fixed Sidebar (72px collapsed -> 250px expanded) */}
      <aside
        onMouseEnter={() => onExpandChange?.(true)}
        onMouseLeave={() => onExpandChange?.(false)}
        aria-label="Sidebar navigation"
        className={`hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:h-screen lg:flex-col bg-linen border-r border-sand-border overflow-hidden transition-[width] duration-[250ms] ease-in-out ${
          expanded ? 'lg:w-[250px] shadow-md' : 'lg:w-[72px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile / Tablet Top Header (hidden on desktop) */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-sand-border bg-linen px-4 py-3 text-ink shadow-sm lg:hidden">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-ink transition-opacity hover:opacity-90"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-white">
            <Pill className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-forest">
            MedEase
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <LanguageSelector />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="rounded-lg p-2 text-ink-secondary hover:bg-subtle hover:text-ink"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-[250px] flex-col bg-linen border-r border-sand-border text-ink shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
