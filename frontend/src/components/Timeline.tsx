import type { ReactNode } from 'react';
import { StatusBadge } from './StatusBadge';

export interface TimelineEntry {
  id: string;
  title: string;
  timestamp: string;
  status?: string;
  description: string;
  meta?: ReactNode;
}

export function Timeline({ entries }: { entries: TimelineEntry[] }) {
  return (
    <ol className="relative space-y-4 border-l border-[var(--border-strong)] pl-5">
      {entries.map((entry) => (
        <li key={entry.id} className="relative">
          <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--accent-primary)]" />
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{entry.title}</span>
                {entry.status && <StatusBadge status={entry.status} />}
              </div>
              <span className="font-mono text-xs text-[var(--text-muted)]">{entry.timestamp}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {entry.description}
            </p>
            {entry.meta && <div className="mt-2">{entry.meta}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
