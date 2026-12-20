import { KeyRound, Plus, RotateCcw, Shield } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDemoState } from '../../app/DemoStateContext';
import { useTheme } from '../../app/ThemeContext';
import { useToast } from '../../app/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dialog } from '../../components/Dialog';
import { HashDisplay } from '../../components/HashDisplay';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { ActorRecord, ActorRole, ApiKeyRecord, ThemeMode, UserAccount } from '../../types';
import { formatDateTime } from '../../utils/format';

export function ActorManagementPage() {
  useDocumentTitle('Actor Management');
  const { state, addActorDemo, toggleActorStatusDemo } = useDemoState();
  const { pushToast } = useToast();

  const [actorId, setActorId] = useState('');
  const [organization, setOrganization] = useState('');
  const [role, setRole] = useState<ActorRole>('contributor');
  const [toggleTarget, setToggleTarget] = useState<ActorRecord | null>(null);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!actorId.trim() || !organization.trim()) {
      pushToast('Validation Error', 'Actor ID and organization are required.', 'warning');
      return;
    }
    addActorDemo(actorId.trim(), organization.trim(), role);
    setActorId('');
    setOrganization('');
    pushToast('Actor Enrolled (Demo)', 'Pinned public key placeholder added in Demo Data.', 'success');
  };

  const columns: ColumnDef<ActorRecord>[] = [
    { key: 'id', header: 'Actor ID', render: (a) => <span className="font-semibold text-[var(--text-primary)]">{a.actorId}</span> },
    { key: 'org', header: 'Organization', render: (a) => <span className="text-xs">{a.organization}</span> },
    { key: 'role', header: 'Role', render: (a) => <span className="font-mono text-xs">{a.role}</span> },
    { key: 'fp', header: 'Pinned Key Fingerprint', render: (a) => <HashDisplay value={a.publicKeyFingerprint} /> },
    { key: 'status', header: 'Status', render: (a) => <StatusBadge status={a.status} /> },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      render: (a) => (
        <button
          type="button"
          onClick={() => setToggleTarget(a)}
          className="rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          {a.status === 'ACTIVE' ? 'Revoke' : 'Reactivate'}
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Actor Management" description="Pinned organization identities and Ed25519 public key trust anchors." />
      <DemoModeBanner />

      <form onSubmit={handleAdd} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Actor ID
          <input
            type="text"
            value={actorId}
            onChange={(e) => setActorId(e.target.value)}
            placeholder="e.g., SensorCluster-South"
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Organization
          <input
            type="text"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="Organization name"
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ActorRole)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="contributor">contributor</option>
            <option value="model_authority">model_authority</option>
            <option value="auditor">auditor</option>
            <option value="verifier">verifier</option>
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" /> Enroll Demo Actor
        </button>
      </form>

      <DataTable columns={columns} rows={state.actors} rowKey={(a) => a.actorId} />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.status === 'ACTIVE' ? `Revoke Actor ${toggleTarget?.actorId}?` : `Reactivate Actor ${toggleTarget?.actorId}?`}
        message="Changing actor status updates Demo Data permissions and simulated trust anchor validation."
        destructive={toggleTarget?.status === 'ACTIVE'}
        confirmLabel={toggleTarget?.status === 'ACTIVE' ? 'Revoke Actor' : 'Reactivate'}
        onCancel={() => setToggleTarget(null)}
        onConfirm={() => {
          if (toggleTarget) {
            toggleActorStatusDemo(toggleTarget.actorId);
            pushToast('Actor Status Updated (Demo)', `${toggleTarget.actorId} status changed.`, 'info');
          }
          setToggleTarget(null);
        }}
      />
    </div>
  );
}

export function UserManagementPage() {
  useDocumentTitle('User Management');
  const { state, addUserDemo, toggleUserStatusDemo } = useDemoState();
  const { pushToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ActorRole>('auditor');

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      pushToast('Validation Error', 'Enter a valid name and email address.', 'warning');
      return;
    }
    addUserDemo(name.trim(), email.trim(), role);
    setName('');
    setEmail('');
    pushToast('Demo User Added', `${email.trim()} added to Demo Data.`, 'success');
  };

  const columns: ColumnDef<UserAccount>[] = [
    { key: 'name', header: 'Name', render: (u) => <span className="font-semibold text-[var(--text-primary)]">{u.name}</span> },
    { key: 'email', header: 'Email', render: (u) => <span className="font-mono text-xs">{u.email}</span> },
    { key: 'role', header: 'Role', render: (u) => <span className="font-mono text-xs">{u.role}</span> },
    { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
    { key: 'last', header: 'Last Active', render: (u) => <span className="text-xs">{formatDateTime(u.lastActiveUtc)}</span> },
    {
      key: 'act',
      header: 'Toggle',
      align: 'right',
      render: (u) => (
        <button
          type="button"
          onClick={() => toggleUserStatusDemo(u.id)}
          className="rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          {u.status === 'ACTIVE' ? 'Disable' : 'Enable'}
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="User Management" description="Console operator accounts and role assignments." />
      <DemoModeBanner />

      <form onSubmit={handleAdd} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Full Name
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@visiontrust.local"
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ActorRole)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="admin">admin</option>
            <option value="auditor">auditor</option>
            <option value="model_authority">model_authority</option>
            <option value="contributor">contributor</option>
            <option value="verifier">verifier</option>
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" /> Add Demo User
        </button>
      </form>

      <DataTable columns={columns} rows={state.users} rowKey={(u) => u.id} />
    </div>
  );
}

export function ApiKeyManagementPage() {
  useDocumentTitle('API Key Management');
  const { state, createApiKeyDemo, revokeApiKeyDemo } = useDemoState();
  const { pushToast } = useToast();

  const [label, setLabel] = useState('');
  const [role, setRole] = useState<ActorRole>('auditor');
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyRecord | null>(null);

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      pushToast('Label Required', 'Enter a descriptive label for the demo API key.', 'warning');
      return;
    }
    const token = createApiKeyDemo(label.trim(), role, state.activeSessionUser || 'admin@visiontrust.local');
    setLabel('');
    setGeneratedToken(token);
    pushToast('Demo API Key Created', 'Simulated key preview generated.', 'success');
  };

  const columns: ColumnDef<ApiKeyRecord>[] = [
    { key: 'label', header: 'Label', render: (k) => <span className="font-semibold text-[var(--text-primary)]">{k.label}</span> },
    { key: 'prefix', header: 'Prefix', render: (k) => <code className="font-mono text-xs">{k.prefix}...</code> },
    { key: 'role', header: 'Role', render: (k) => <span className="font-mono text-xs">{k.role}</span> },
    { key: 'status', header: 'Status', render: (k) => <StatusBadge status={k.status} /> },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      render: (k) =>
        k.status === 'ACTIVE' ? (
          <button
            type="button"
            onClick={() => setRevokeTarget(k)}
            className="rounded-md border border-[var(--status-quarantine-border)] px-2.5 py-1 text-xs font-medium text-[var(--status-quarantine-fg)] hover:bg-[var(--status-quarantine-bg)]"
          >
            Revoke
          </button>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">Revoked</span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="API Key Management"
        description="Manage bearer tokens for automated pipelines and verifier nodes (Demo Data UI)."
        badge={<KeyRound className="h-5 w-5 text-[var(--accent-primary-text)]" />}
      />
      <DemoModeBanner context="Keys issued here are non-functional Demo Data placeholders to preview the administrative UI workflow." />

      <form onSubmit={handleCreate} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
        <label className="flex-1 min-w-[200px] text-xs font-medium text-[var(--text-secondary)]">
          Key Label
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g., CI Ingestion Agent"
            className="mt-1 block w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ActorRole)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="auditor">auditor</option>
            <option value="verifier">verifier</option>
            <option value="contributor">contributor</option>
            <option value="admin">admin</option>
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" /> Issue Demo Key
        </button>
      </form>

      <DataTable columns={columns} rows={state.apiKeys} rowKey={(k) => k.id} />

      <Dialog
        open={Boolean(generatedToken)}
        title="Demo API Key Generated"
        description="This simulated token is shown once for UI preview only."
        onClose={() => setGeneratedToken(null)}
      >
        {generatedToken && <HashDisplay label="Demo Token" value={generatedToken} full />}
      </Dialog>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title={`Revoke API Key "${revokeTarget?.label}"?`}
        message="Revoking this key marks it inactive in Demo Data."
        destructive
        confirmLabel="Revoke Key"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (revokeTarget) {
            revokeApiKeyDemo(revokeTarget.id);
            pushToast('Demo Key Revoked', `${revokeTarget.label} revoked.`, 'warning');
          }
          setRevokeTarget(null);
        }}
      />
    </div>
  );
}

export function SettingsPage() {
  useDocumentTitle('Settings');
  const { state, updateSettingsDemo, resetDemoStore } = useDemoState();
  const { mode, setMode } = useTheme();
  const { pushToast } = useToast();
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div>
      <PageHeader
        title="Workspace Settings"
        description="Theme preferences, API endpoint configuration, risk thresholds, and offline mode defaults."
        actions={
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--status-quarantine-border)] px-3.5 py-2 text-xs font-medium text-[var(--status-quarantine-fg)] hover:bg-[var(--status-quarantine-bg)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
          </button>
        }
      />
      <DemoModeBanner />

      <div className="max-w-2xl space-y-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)] text-xs">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block font-medium text-[var(--text-secondary)]">
            Active Theme Mode
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ThemeMode)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="light">Light (Default)</option>
              <option value="dark">Dark</option>
              <option value="system">System Preference</option>
            </select>
          </label>
          <label className="block font-medium text-[var(--text-secondary)]">
            Backend API Base URL
            <input
              type="text"
              value={state.settings.apiBaseUrl}
              onChange={(e) => updateSettingsDemo({ apiBaseUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block font-medium text-[var(--text-secondary)]">
            Quarantine Risk Threshold
            <input
              type="number"
              step="0.05"
              min="0.5"
              max="0.99"
              value={state.settings.quarantineRiskThreshold}
              onChange={(e) => updateSettingsDemo({ quarantineRiskThreshold: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block font-medium text-[var(--text-secondary)]">
            Review Risk Threshold
            <input
              type="number"
              step="0.05"
              min="0.1"
              max="0.8"
              value={state.settings.reviewRiskThreshold}
              onChange={(e) => updateSettingsDemo({ reviewRiskThreshold: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>

        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <label className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={state.settings.offlineStrictMode}
              onChange={(e) => updateSettingsDemo({ offlineStrictMode: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>Enforce Strict Offline Mode on Backend Integration</span>
          </label>
          <label className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={state.settings.requirePinnedSignerKey}
              onChange={(e) => updateSettingsDemo({ requirePinnedSignerKey: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>Reject Receipts Signed by Unpinned Public Keys</span>
          </label>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset Frontend Demo Data?"
        message="This restores all demo datasets, models, receipts, ledger blocks, and user lists to their initial seeded state."
        destructive
        confirmLabel="Reset Store"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemoStore();
          setConfirmReset(false);
          pushToast('Demo Store Restored', 'All frontend Demo Data records have been reset.', 'info');
        }}
      />
    </div>
  );
}

export function LoginPage() {
  useDocumentTitle('Sign In');
  const { loginDemo } = useDemoState();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('elena.vance@visiontrust.local');
  const [password, setPassword] = useState('demo-operator-pass');
  const [error, setError] = useState<string | null>(null);

  const handleLogin = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim().includes('@') || password.trim().length < 4) {
      setError('Enter a valid operator email and passphrase (at least 4 characters).');
      return;
    }
    loginDemo(email.trim());
    pushToast('Demo Session Active', `Signed into frontend preview as ${email.trim()}.`, 'success');
    navigate('/');
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 shadow-[var(--shadow-md)]">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--text-on-accent)]">
          <Shield className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">VISIONTRUST</h1>
          <p className="text-xs text-[var(--text-muted)]">Evidence Over Blind Trust.</p>
        </div>
      </div>

      <div className="mb-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-3 text-xs text-[var(--text-secondary)]">
        <strong>Demo Sign-In:</strong> Frontend preview mode only. Real authentication will bind to backend API RBAC.
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-[var(--status-quarantine-border)] bg-[var(--status-quarantine-bg)] p-2.5 text-xs text-[var(--status-quarantine-fg)]">
          {error}
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4">
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Operator Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Passphrase
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
          />
        </label>
        <button
          type="submit"
          className="w-full rounded-lg bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          Enter Console (Demo)
        </button>
      </form>
    </div>
  );
}
