import type { Disposition, Severity } from '../types';

export function StatusBadge({ status }: { status: Disposition | Severity | string }) {
  const normalized = String(status).toUpperCase();
  let cls = 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)] border-[var(--status-neutral-border)]';

  if (['ACCEPT', 'PASS', 'VALID', 'ACTIVE', 'LOW', 'TRUSTED', 'DEMO_PASS'].includes(normalized)) {
    cls = 'bg-[var(--status-accept-bg)] text-[var(--status-accept-fg)] border-[var(--status-accept-border)]';
  } else if (['REVIEW', 'MEDIUM', 'WARNING', 'ISSUED', 'OPERATIONAL_DRIFT'].includes(normalized)) {
    cls = 'bg-[var(--status-review-bg)] text-[var(--status-review-fg)] border-[var(--status-review-border)]';
  } else if (
    ['QUARANTINE', 'CRITICAL', 'HIGH', 'FAIL', 'DEMO_FAIL', 'REVOKED', 'DISABLED', 'REPLAY_BLOCKED', 'TAMPERED_DEMO', 'SUSPICIOUS_MANIPULATION'].includes(normalized)
  ) {
    cls = 'bg-[var(--status-quarantine-bg)] text-[var(--status-quarantine-fg)] border-[var(--status-quarantine-border)]';
  }

  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium tracking-wide ${cls}`}>
      {normalized.replace(/_/g, ' ')}
    </span>
  );
}
