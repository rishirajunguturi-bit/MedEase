export default function FeatureCard({
  icon: Icon,
  title,
  description,
  accentClass = 'bg-forest-container text-forest',
}) {
  return (
    <div className="rounded-xl border border-sand-border bg-surface p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mint-accent hover:shadow-md">
      <div className={`mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg ${accentClass}`}>
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="font-display text-sm font-bold text-ink mb-1.5">{title}</h3>
      <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
    </div>
  );
}
