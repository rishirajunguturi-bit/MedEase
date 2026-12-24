import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Menu, Pill, X } from 'lucide-react';
import LanguageSelector from '../components/LanguageSelector';
import { useLanguage } from '../utils/i18n';

export default function PublicLayout() {
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-linen text-ink overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-sand-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ink transition-opacity hover:opacity-90"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest text-white shadow-sm">
              <Pill className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-forest">
              MedEase
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Public navigation" className="hidden items-center gap-5 md:flex">
            <a
              href="/#features"
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-forest"
            >
              {t('features')}
            </a>
            <a
              href="/#how-it-works"
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-forest"
            >
              {t('howItWorks')}
            </a>
            <LanguageSelector />
            <Link
              to="/dashboard"
              className="inline-flex items-center rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-hover"
            >
              {t('dashboard')}
            </Link>
          </nav>

          {/* Mobile Controls */}
          <div className="flex items-center gap-2 md:hidden">
            <LanguageSelector />
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              className="rounded-lg p-2 text-ink-secondary hover:bg-subtle"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobile public navigation"
            className="border-t border-sand-border bg-surface px-4 py-3 space-y-2 md:hidden"
          >
            <a
              href="/#features"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-subtle"
            >
              {t('features')}
            </a>
            <a
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-subtle"
            >
              {t('howItWorks')}
            </a>
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg bg-forest px-3 py-2 text-center text-sm font-semibold text-white hover:bg-forest-hover"
            >
              {t('dashboard')}
            </Link>
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
