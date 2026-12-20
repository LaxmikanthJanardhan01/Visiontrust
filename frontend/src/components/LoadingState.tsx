import { Loader2 } from 'lucide-react';

export function LoadingState({ label = 'Loading records...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-12 text-sm text-[var(--text-secondary)]">
      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
      <span>{label}</span>
    </div>
  );
}
