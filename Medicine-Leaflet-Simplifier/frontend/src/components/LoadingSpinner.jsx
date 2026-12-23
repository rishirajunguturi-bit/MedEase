import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', size = 'md' }) {
  const sizeClass = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-7 w-7',
  }[size];

  return (
    <div className="inline-flex items-center gap-2 text-slate-600">
      <Loader2 className={`${sizeClass} animate-spin text-teal-700`} />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  );
}
