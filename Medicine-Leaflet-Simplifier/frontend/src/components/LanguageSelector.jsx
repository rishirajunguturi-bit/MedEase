import { Globe } from 'lucide-react';

const LANGUAGES = ['English', 'Telugu', 'Hindi', 'Tamil', 'Kannada'];

export default function LanguageSelector({ value, onChange, disabled = false }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm">
      <Globe className="h-4 w-4 text-teal-700 shrink-0" />
      <label htmlFor="language-selector" className="sr-only">
        Select language
      </label>
      <select
        id="language-selector"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="bg-transparent text-sm font-medium text-slate-700 focus:outline-none cursor-pointer disabled:opacity-60"
      >
        {LANGUAGES.map((lang) => (
          <option key={lang} value={lang}>
            {lang}
          </option>
        ))}
      </select>
    </div>
  );
}
