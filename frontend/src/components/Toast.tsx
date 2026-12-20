import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useToast } from '../app/ToastContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((t) => {
        const Icon =
          t.kind === 'success'
            ? CheckCircle2
            : t.kind === 'error'
              ? AlertCircle
              : t.kind === 'warning'
                ? AlertTriangle
                : Info;
        const iconColor =
          t.kind === 'success'
            ? 'text-[var(--status-accept-fg)]'
            : t.kind === 'error'
              ? 'text-[var(--status-quarantine-fg)]'
              : t.kind === 'warning'
                ? 'text-[var(--status-review-fg)]'
                : 'text-[var(--accent-primary-text)]';

        return (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-md)]"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="flex-1 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">{t.title}</div>
              {t.message && <div className="mt-0.5 text-[var(--text-secondary)]">{t.message}</div>}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
