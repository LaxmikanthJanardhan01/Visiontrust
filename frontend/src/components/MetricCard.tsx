import type { LucideIcon } from 'lucide-react';

export function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'neutral',
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  tone?: 'neutral' | 'accept' | 'review' | 'quarantine';
}) {
  const accent =
    tone === 'accept'
      ? 'text-[var(--status-accept-fg)]'
      : tone === 'review'
        ? 'text-[var(--status-review-fg)]'
        : tone === 'quarantine'
          ? 'text-[var(--status-quarantine-fg)]'
          : 'text-[var(--text-primary)]';

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
          {title}
        </span>
        {Icon && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-1.5 text-[var(--text-secondary)]">
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div className={`mt-2 text-2xl font-semibold tracking-tight ${accent}`}>{value}</div>
      {subtitle && <p className="mt-1 text-xs text-[var(--text-muted)]">{subtitle}</p>}
    </div>
  );
}
