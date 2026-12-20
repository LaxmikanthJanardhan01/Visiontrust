export interface TabOption {
  id: string;
  label: string;
  count?: number;
}

export function Tabs({
  tabs,
  activeId,
  onChange,
}: {
  tabs: TabOption[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap gap-1 border-b border-[var(--border-subtle)]">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2 text-sm font-medium transition-colors ${
              active
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary-text)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
