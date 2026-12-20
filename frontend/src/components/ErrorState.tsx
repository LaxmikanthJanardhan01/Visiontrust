import { AlertTriangle } from 'lucide-react';

export function ErrorState({
  title = 'Unable to Load View',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--status-quarantine-border)] bg-[var(--status-quarantine-bg)] px-6 py-8 text-center">
      <AlertTriangle className="h-6 w-6 text-[var(--status-quarantine-fg)]" />
      <h3 className="mt-2 text-sm font-semibold text-[var(--status-quarantine-fg)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          Retry
        </button>
      )}
    </div>
  );
}
