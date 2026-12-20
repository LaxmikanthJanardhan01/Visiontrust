import { ChevronRight } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type { WorkflowStageId } from '../types';

const WORKFLOW_STEPS: Array<{ id: WorkflowStageId; label: string; to: string }> = [
  { id: 'data', label: '1. Data', to: '/datasets' },
  { id: 'model', label: '2. Model', to: '/models' },
  { id: 'inference', label: '3. Inference', to: '/inference' },
  { id: 'shift', label: '4. Shift', to: '/shift' },
  { id: 'provenance', label: '5. Provenance', to: '/provenance/custody' },
  { id: 'report', label: '6. Trust Report', to: '/reports' },
];

export function WorkflowStepper({ activeStage }: { activeStage?: WorkflowStageId }) {
  return (
    <nav
      aria-label="Assurance workflow"
      className="mb-5 flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs shadow-[var(--shadow-sm)]"
    >
      <span className="mr-1 font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        Workflow:
      </span>
      {WORKFLOW_STEPS.map((step, idx) => {
        const isCurrent = activeStage === step.id;
        return (
          <div key={step.id} className="inline-flex items-center gap-1">
            <NavLink
              to={step.to}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                isCurrent
                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-text)] border border-[var(--status-accept-border)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {step.label}
            </NavLink>
            {idx < WORKFLOW_STEPS.length - 1 && (
              <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            )}
          </div>
        );
      })}
    </nav>
  );
}
