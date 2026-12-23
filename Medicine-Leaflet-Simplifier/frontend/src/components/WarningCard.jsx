import { AlertCircle, AlertTriangle, Info } from 'lucide-react';

const CATEGORY_STYLES = {
  'Critical Warning': {
    container: 'border-rose-200 bg-rose-50 text-rose-950',
    iconWrap: 'bg-rose-100 text-rose-700',
    Icon: AlertCircle,
  },
  Caution: {
    container: 'border-amber-200 bg-amber-50 text-amber-950',
    iconWrap: 'bg-amber-100 text-amber-700',
    Icon: AlertTriangle,
  },
  'General Information': {
    container: 'border-blue-200 bg-blue-50 text-blue-950',
    iconWrap: 'bg-blue-100 text-blue-700',
    Icon: Info,
  },
};

export default function WarningCard({
  category = 'General Information',
  title,
  message,
}) {
  if (!message) return null;

  const style = CATEGORY_STYLES[category] || CATEGORY_STYLES['General Information'];
  const Icon = style.Icon;

  return (
    <div className={`rounded-xl border p-4 ${style.container}`}>
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${style.iconWrap}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider">{category}</span>
            {title && <span className="text-sm font-semibold">— {title}</span>}
          </div>
          <p className="text-sm leading-relaxed">{message}</p>
        </div>
      </div>
    </div>
  );
}
