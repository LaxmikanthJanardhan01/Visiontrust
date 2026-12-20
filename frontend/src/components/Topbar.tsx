import { LogOut, Menu, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useDemoState } from '../app/DemoStateContext';
import { ThemeToggle } from './ThemeToggle';

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { state, logoutDemo } = useDemoState();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)] px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--status-neutral-border)] bg-[var(--status-neutral-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-neutral-fg)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-primary-text)]" />
            Offline Console · Demo Data
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <ThemeToggle />
        {state.activeSessionUser ? (
          <div className="flex items-center gap-2">
            <Link
              to="/admin/settings"
              className="hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] md:inline-block"
            >
              {state.activeSessionUser}
            </Link>
            <button
              type="button"
              onClick={() => {
                logoutDemo();
                navigate('/login');
              }}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
