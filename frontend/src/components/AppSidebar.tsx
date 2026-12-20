import {
  Activity,
  BarChart3,
  Boxes,
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  FileText,
  GitBranch,
  History,
  KeyRound,
  LayoutDashboard,
  Link2,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';

export interface NavGroup {
  title: string;
  items: Array<{
    label: string;
    to: string;
    icon: typeof LayoutDashboard;
    end?: boolean;
  }>;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Dashboard',
    items: [
      { label: 'Dashboard Overview', to: '/', icon: LayoutDashboard, end: true },
      { label: 'Security Overview', to: '/security', icon: ShieldAlert },
      { label: 'Recent Activity', to: '/activity', icon: Activity },
    ],
  },
  {
    title: 'Dataset Assurance',
    items: [
      { label: 'Dataset Management', to: '/datasets', icon: Database, end: true },
      { label: 'Dataset Upload', to: '/datasets/upload', icon: Upload },
      { label: 'Dataset Findings', to: '/datasets/findings', icon: ShieldAlert },
      { label: 'Sample Explorer', to: '/datasets/samples', icon: Boxes },
    ],
  },
  {
    title: 'Model Assurance',
    items: [
      { label: 'Model Registry', to: '/models', icon: Cpu, end: true },
      { label: 'Model Registration', to: '/models/register', icon: Upload },
      { label: 'Model Audit History', to: '/models/history', icon: History },
    ],
  },
  {
    title: 'Inference Assurance',
    items: [
      { label: 'Inference Console', to: '/inference', icon: CheckCircle2, end: true },
      { label: 'Inference History', to: '/inference/history', icon: History },
      { label: 'Inference Receipts', to: '/inference/receipts', icon: FileCheck2 },
      { label: 'Receipt Verification', to: '/inference/verify', icon: Shield },
    ],
  },
  {
    title: 'Distribution Shift',
    items: [
      { label: 'Shift Dashboard', to: '/shift', icon: BarChart3, end: true },
      { label: 'Reference Profiles', to: '/shift/profiles', icon: SlidersHorizontal },
      { label: 'Distribution Comparison', to: '/shift/compare', icon: Activity },
      { label: 'Shift Findings', to: '/shift/findings', icon: ShieldAlert },
    ],
  },
  {
    title: 'Provenance & Integrity',
    items: [
      { label: 'Custody History', to: '/provenance/custody', icon: Link2 },
      { label: 'Dataset Lineage', to: '/provenance/datasets', icon: GitBranch },
      { label: 'Model Lineage', to: '/provenance/models', icon: GitBranch },
      { label: 'Provenance Verification', to: '/provenance/verify', icon: CheckCircle2 },
      { label: 'Ledger Explorer', to: '/ledger', icon: Lock, end: true },
      { label: 'Merkle Checkpoints', to: '/ledger/checkpoints', icon: FileCheck2 },
      { label: 'Trust Passport', to: '/trust-passport', icon: Shield },
    ],
  },
  {
    title: 'Reports',
    items: [{ label: 'Reports Dashboard', to: '/reports', icon: FileText }],
  },
  {
    title: 'Administration',
    items: [
      { label: 'Actor Management', to: '/admin/actors', icon: Shield },
      { label: 'User Management', to: '/admin/users', icon: Users },
      { label: 'API Key Management', to: '/admin/api-keys', icon: KeyRound },
      { label: 'Settings', to: '/admin/settings', icon: Settings },
    ],
  },
];

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const sidebarBody = (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <NavLink to="/" onClick={onCloseMobile} className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--text-on-accent)]">
            <Shield className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight">VISIONTRUST</div>
              <div className="truncate text-[10px] text-[var(--text-muted)]">
                Evidence Over Blind Trust.
              </div>
            </div>
          )}
        </NavLink>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] lg:inline-flex"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            {!collapsed && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.title}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onCloseMobile}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          isActive
                            ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-text)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {!collapsed && (
        <div className="border-t border-[var(--border-subtle)] px-4 py-3 text-[11px] text-[var(--text-muted)]">
          <div className="font-medium text-[var(--text-secondary)]">VISIONTRUST</div>
          <div>Evidence Over Blind Trust.</div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside
        className={`hidden shrink-0 border-r border-[var(--border-subtle)] transition-all duration-200 lg:block ${
          collapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarBody}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[var(--bg-overlay)]" onClick={onCloseMobile} />
          <aside className="relative z-10 h-full w-72 border-r border-[var(--border-subtle)]">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
