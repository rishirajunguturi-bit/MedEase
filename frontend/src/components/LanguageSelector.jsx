import { Globe } from 'lucide-react';
import { LANGUAGE_OPTIONS, useLanguage } from '../utils/i18n';

export default function LanguageSelector({ value, onChange, disabled = false }) {
  const ctx = useLanguage();
  const currentVal = value !== undefined ? value : ctx.language;
  const handleChange = onChange || ctx.setLanguage;

  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-sand-border bg-surface px-3 py-1.5 shadow-sm">
      <Globe className="h-4 w-4 text-indigoBrand shrink-0" />
      <label htmlFor="language-selector" className="sr-only">
        Select language
      </label>
      <select
        id="language-selector"
        value={currentVal}
        onChange={(e) => handleChange(e.target.value)}
        disabled={disabled}
        className="bg-transparent text-sm font-medium text-ink focus:outline-none cursor-pointer disabled:opacity-60"
      >
        {LANGUAGE_OPTIONS.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.native}
          </option>
        ))}
      </select>
    </div>
  );
}
