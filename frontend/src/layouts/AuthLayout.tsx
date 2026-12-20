import { Shield } from 'lucide-react';
import type { ReactNode } from 'react';
import { ThemeToggle } from '../components/ThemeToggle';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)] px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--text-on-accent)]">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">VISIONTRUST</div>
            <div className="text-[10px] text-[var(--text-muted)]">Evidence Over Blind Trust.</div>
          </div>
        </div>
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center justify-center p-4">{children}</main>
      <footer className="border-t border-[var(--border-subtle)] py-3 text-center text-xs text-[var(--text-muted)]">
        VISIONTRUST — Evidence Over Blind Trust.
      </footer>
    </div>
  );
}
