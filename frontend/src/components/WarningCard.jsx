import { AlertCircle, AlertTriangle, Info } from 'lucide-react';

const CATEGORY_STYLES = {
  'Critical Warning': {
    container: 'border-danger/30 bg-danger-container text-danger-ink',
    iconWrap: 'bg-surface/80 text-danger',
    Icon: AlertCircle,
  },
  Caution: {
    container: 'border-caution/30 bg-caution-container text-caution-ink',
    iconWrap: 'bg-surface/80 text-caution',
    Icon: AlertTriangle,
  },
  'General Information': {
    container: 'border-info-border bg-info-container text-info-ink',
    iconWrap: 'bg-surface/80 text-info',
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
