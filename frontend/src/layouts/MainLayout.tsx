import { useState, type ReactNode } from 'react';
import { AppSidebar } from '../components/AppSidebar';
import { Topbar } from '../components/Topbar';

export function MainLayout({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-3 text-xs text-[var(--text-muted)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>VISIONTRUST — Evidence Over Blind Trust.</span>
            <span>Frontend Preview Mode (Demo Data)</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
