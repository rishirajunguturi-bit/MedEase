import { Link } from 'react-router-dom';
import { Pill } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-sand-border bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-white">
                <Pill className="h-4 w-4" />
              </div>
              <span className="font-display text-base font-bold text-ink">MedEase</span>
            </div>
            <p className="text-sm leading-relaxed text-ink-secondary">{t('footerDesc')}</p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle mb-3">
              {t('navigationHeading')}
            </h4>
            <ul className="space-y-2 text-sm text-ink-secondary">
              <li>
                <Link to="/" className="hover:text-forest transition-colors">
                  {t('home')}
                </Link>
              </li>
              <li>
                <a href="/#features" className="hover:text-forest transition-colors">
                  {t('features')}
                </a>
              </li>
              <li>
                <a href="/#how-it-works" className="hover:text-forest transition-colors">
                  {t('howItWorks')}
                </a>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-forest transition-colors">
                  {t('dashboard')}
                </Link>
              </li>
              <li>
                <Link to="/chat" className="hover:text-forest transition-colors">
                  {t('chatInterfaceLink')}
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-forest transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-forest transition-colors">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle mb-3">
              {t('disclaimerTitle')}
            </h4>
            <p className="text-xs leading-relaxed text-ink-subtle">{t('homeDisclaimer')}</p>
          </div>
        </div>

        <div className="mt-8 border-t border-sand-border/70 pt-6 text-center text-xs text-ink-subtle">
          © {new Date().getFullYear()} MedEase.
        </div>
      </div>
    </footer>
  );
}
