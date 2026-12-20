import { Info } from 'lucide-react';

export function DemoModeBanner({ context }: { context?: string }) {
  return (
    <div
      role="note"
      className="mb-5 flex items-start gap-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary-text)]" />
      <div>
        <span className="font-semibold text-[var(--text-primary)]">Demo Data Mode:</span>{' '}
        {context ||
          'All metrics, digests, receipts, and verification checks shown here are frontend Demo Data previews. Connect a backend assurance engine for live cryptographic and ML verification.'}
      </div>
    </div>
  );
}
