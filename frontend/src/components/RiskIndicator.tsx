export function RiskIndicator({ score, label }: { score: number; label?: string }) {
  const clamped = Math.max(0, Math.min(1, score));
  const pct = Math.round(clamped * 100);
  const barColor =
    clamped >= 0.7
      ? 'bg-[var(--status-quarantine-fg)]'
      : clamped >= 0.4
        ? 'bg-[var(--status-review-fg)]'
        : 'bg-[var(--accent-primary)]';

  return (
    <div className="flex items-center gap-2.5 min-w-[120px]">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="font-mono text-xs font-medium text-[var(--text-secondary)] w-10 text-right">
        {label ?? `${pct}%`}
      </span>
    </div>
  );
}
