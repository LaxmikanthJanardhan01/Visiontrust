import { ArrowRight, Play, ShieldAlert, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDemoState } from '../../app/DemoStateContext';
import { useToast } from '../../app/ToastContext';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dropdown } from '../../components/Dropdown';
import { FileUploader, type SelectedFilePreview } from '../../components/FileUploader';
import { FilterPanel } from '../../components/FilterPanel';
import { HashDisplay } from '../../components/HashDisplay';
import { MetricCard } from '../../components/MetricCard';
import { PageHeader } from '../../components/PageHeader';
import { SearchFilter } from '../../components/SearchFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTableState } from '../../hooks/useTableState';
import type { AccessTier, ModelAuditHistoryEntry, ModelFormat, RegisteredModel } from '../../types';
import { formatDateTime } from '../../utils/format';

export function ModelRegistryPage() {
  useDocumentTitle('Model Registry');
  const { state } = useDemoState();
  const navigate = useNavigate();
  const [formatFilter, setFormatFilter] = useState('ALL');

  const items = formatFilter === 'ALL' ? state.models : state.models.filter((m) => m.format === formatFilter);
  const table = useTableState<RegisteredModel>({ items, initialSortKey: 'registeredAt', pageSize: 6 });

  const columns: ColumnDef<RegisteredModel>[] = [
    {
      key: 'name',
      header: 'Model',
      sortKey: 'name',
      render: (m) => (
        <div>
          <Link to={`/models/${m.id}`} className="font-semibold text-[var(--text-primary)] hover:underline">
            {m.name}
          </Link>
          <div className="text-xs text-[var(--text-muted)]">v{m.version} · {m.format}</div>
        </div>
      ),
    },
    { key: 'tier', header: 'Access Tier', sortKey: 'declaredAccessTier', render: (m) => <span className="font-mono text-xs">Tier {m.declaredAccessTier}</span> },
    { key: 'sha', header: 'File SHA-256', render: (m) => <HashDisplay value={m.fileSha256} /> },
    {
      key: 'battery',
      header: 'Behavioral Probes',
      render: (m) => <span className="font-mono text-xs">{m.goldenBatteryPassed}/{m.goldenBatteryTotal}</span>,
    },
    { key: 'disp', header: 'Disposition', sortKey: 'disposition', render: (m) => <StatusBadge status={m.disposition} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (m) => (
        <Link
          to={`/models/${m.id}/verify`}
          className="rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          Verify
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Model Registry"
        description="Enrolled ONNX, TorchScript, and weight artifacts with pinned digests and declared access tiers."
        actions={
          <Link
            to="/models/register"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Upload className="h-3.5 w-3.5" /> Register Model
          </Link>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="model" />

      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search models by name, version, or digest..." />
        <Dropdown
          label="Format"
          value={formatFilter}
          onChange={setFormatFilter}
          options={[
            { value: 'ALL', label: 'All Formats' },
            { value: 'ONNX', label: 'ONNX' },
            { value: 'TorchScript', label: 'TorchScript' },
            { value: 'SafeTensors', label: 'SafeTensors' },
          ]}
        />
      </FilterPanel>

      <DataTable
        columns={columns}
        rows={table.pagedItems}
        rowKey={(m) => m.id}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSort={table.toggleSort}
        page={table.page}
        totalPages={table.totalPages}
        totalItems={table.totalItems}
        onPageChange={table.setPage}
        onRowClick={(m) => navigate(`/models/${m.id}`)}
      />
    </div>
  );
}

export function ModelRegistrationPage() {
  useDocumentTitle('Model Registration');
  const { registerModelDemo } = useDemoState();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [format, setFormat] = useState<ModelFormat>('ONNX');
  const [accessTier, setAccessTier] = useState<AccessTier>(1);
  const [filePreview, setFilePreview] = useState<SelectedFilePreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Model name is required.');
      return;
    }
    const model = registerModelDemo({
      name: name.trim(),
      version: version.trim() || '1.0.0',
      format,
      accessTier,
      fileDigest: filePreview?.sha256Preview,
    });
    pushToast('Demo Model Enrolled', `${model.name} v${model.version} enrolled at Access Tier ${accessTier}.`, 'success');
    navigate(`/models/${model.id}`);
  };

  return (
    <div>
      <PageHeader
        title="Model Registration"
        description="Enroll a model artifact with an explicit access-tier contract (0: Black Box, 1: Weights, 2: Internals)."
      />
      <DemoModeBanner context="Client-side registration hashes the chosen file locally and creates a Demo Data entry. Safe ONNX/TorchScript loading occurs on the backend." />
      <WorkflowStepper activeStage="model" />

      <form
        onSubmit={handleSubmit}
        className="mx-auto max-w-2xl space-y-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)]"
      >
        <FileUploader
          accept=".onnx,.pt,.pth,.ts,.safetensors"
          label="Drop .onnx, .ts, or .safetensors artifact, or click to browse"
          helperText="Computes local SHA-256 fingerprint preview in browser."
          onSelect={(p) => {
            setFilePreview(p);
            if (!name) setName(p.name.replace(/\.[^.]+$/, ''));
          }}
        />

        {error && (
          <div className="rounded-lg border border-[var(--status-quarantine-border)] bg-[var(--status-quarantine-bg)] px-3 py-2 text-xs text-[var(--status-quarantine-fg)]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Model Name *
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., MobileNetV3-Edge-v2"
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Version
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Format
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as ModelFormat)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="ONNX">ONNX (.onnx)</option>
              <option value="TorchScript">TorchScript (.ts)</option>
              <option value="SafeTensors">SafeTensors (.safetensors)</option>
              <option value="PyTorchStateDict">PyTorch state_dict (weights_only)</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Declared Access Tier
            <select
              value={accessTier}
              onChange={(e) => setAccessTier(Number(e.target.value) as AccessTier)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value={0}>Tier 0 — Black Box (Outputs Only)</option>
              <option value={1}>Tier 1 — Weights Readable</option>
              <option value={2}>Tier 2 — Internals & Activations Readable</option>
            </select>
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <Link
            to="/models"
            className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            Enroll Demo Model
          </button>
        </div>
      </form>
    </div>
  );
}

export function ModelDetailsPage() {
  useDocumentTitle('Model Details');
  const { modelId } = useParams();
  const { state } = useDemoState();
  const mdl = state.models.find((m) => m.id === modelId) || state.models[0];
  const digestMatch = mdl.fileSha256 === mdl.pinnedTrustedSha256;

  return (
    <div>
      <PageHeader
        title={`${mdl.name} (v${mdl.version})`}
        description={`${mdl.format} · Access Tier ${mdl.declaredAccessTier} · Input ${mdl.inputShape}`}
        badge={<StatusBadge status={mdl.disposition} />}
        actions={
          <div className="flex gap-2">
            <Link
              to={`/models/${mdl.id}/verify`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              Verify Model <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/inference"
              className="rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Next: Inference Console
            </Link>
          </div>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="model" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Pinned Hash Match"
          value={digestMatch ? 'MATCH' : 'MISMATCH'}
          subtitle="SHA-256 vs enrolled registry"
          tone={digestMatch ? 'accept' : 'quarantine'}
        />
        <MetricCard
          title="200-Probe Fingerprint"
          value={`${mdl.goldenBatteryPassed}/${mdl.goldenBatteryTotal}`}
          subtitle={`Cosine distance: ${mdl.behavioralDistance.toExponential(2)}`}
          tone={mdl.goldenBatteryPassed === mdl.goldenBatteryTotal ? 'accept' : 'quarantine'}
        />
        <MetricCard
          title="STRIP Mean Entropy"
          value={mdl.stripMeanEntropy !== null ? mdl.stripMeanEntropy.toFixed(2) : 'UNAVAILABLE'}
          subtitle="Superposition entropy check"
          tone={mdl.stripMeanEntropy !== null && mdl.stripMeanEntropy < 0.5 ? 'quarantine' : 'neutral'}
        />
        <MetricCard
          title="Neural Cleanse MAD"
          value={mdl.neuralCleanseAnomalyIndex !== null ? mdl.neuralCleanseAnomalyIndex.toFixed(2) : 'UNAVAILABLE'}
          subtitle="Threshold > 2.0 indicates shortcut"
          tone={mdl.neuralCleanseAnomalyIndex !== null && mdl.neuralCleanseAnomalyIndex > 2 ? 'quarantine' : 'neutral'}
        />
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5">
        <HashDisplay label="Candidate SHA-256" value={mdl.fileSha256} />
        <HashDisplay label="Pinned SHA-256" value={mdl.pinnedTrustedSha256} />
        {mdl.weightDigestSha256 && <HashDisplay label="Weight Digest" value={mdl.weightDigestSha256} />}
        {mdl.graphHashSha256 && <HashDisplay label="Graph Hash" value={mdl.graphHashSha256} />}
      </div>

      {mdl.unavailableChecks.length > 0 && (
        <div className="mt-5 rounded-xl border border-[var(--status-review-border)] bg-[var(--status-review-bg)] p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--status-review-fg)]">
            <ShieldAlert className="h-4 w-4" />
            Access Tier Honesty — Unavailable Checks
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--text-secondary)]">
            {mdl.unavailableChecks.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </div>
      )}

      {mdl.layerStats.length > 0 && (
        <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Per-Layer Parameter Statistics (Demo Data)</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase">
                  <th className="py-2 pr-4">Layer</th>
                  <th className="py-2 pr-4">Shape</th>
                  <th className="py-2 pr-4">Mean</th>
                  <th className="py-2 pr-4">Std</th>
                  <th className="py-2 pr-4">L2 Norm</th>
                  <th className="py-2 pr-4">Kurtosis</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                {mdl.layerStats.map((ls) => (
                  <tr key={ls.layerName}>
                    <td className="py-2.5 pr-4 font-semibold text-[var(--text-primary)]">{ls.layerName}</td>
                    <td className="py-2.5 pr-4">{ls.shape}</td>
                    <td className="py-2.5 pr-4">{ls.mean.toFixed(4)}</td>
                    <td className="py-2.5 pr-4">{ls.std.toFixed(4)}</td>
                    <td className="py-2.5 pr-4">{ls.l2Norm.toFixed(2)}</td>
                    <td className="py-2.5 pr-4">{ls.kurtosis.toFixed(2)}</td>
                    <td className="py-2.5 font-sans"><StatusBadge status={ls.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function ModelVerificationPage() {
  useDocumentTitle('Model Verification');
  const { modelId } = useParams();
  const { state, runModelVerificationDemo } = useDemoState();
  const { pushToast } = useToast();
  const mdl = state.models.find((m) => m.id === modelId) || state.models[0];
  const [simulatedRun, setSimulatedRun] = useState(false);

  const handleRunVerification = () => {
    runModelVerificationDemo(mdl.id);
    setSimulatedRun(true);
    pushToast('Demo Verification Preview', `Recorded simulated verification for ${mdl.name}.`, 'info');
  };

  return (
    <div>
      <PageHeader
        title={`Model Verification · ${mdl.name}`}
        description="Execute simulated Tier-appropriate verification checks and inspect limitations."
        badge={<StatusBadge status={simulatedRun ? mdl.disposition : 'REVIEW'} />}
        actions={
          <button
            type="button"
            onClick={handleRunVerification}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Play className="h-3.5 w-3.5" /> Run Simulated Verification (Demo)
          </button>
        }
      />
      <DemoModeBanner context="Triggering verification here previews the Tier 0/1/2 workflow using Demo Data. It does not execute real model weights or prove backdoor absence." />
      <WorkflowStepper activeStage="model" />

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Verification Matrix (Access Tier {mdl.declaredAccessTier})</h2>
        {!simulatedRun ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Click <strong>Run Simulated Verification (Demo)</strong> above to generate a new simulated audit history entry for this model.
          </p>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-subtle)] p-3">
              <span>Cryptographic SHA-256 Digest Comparison</span>
              <StatusBadge status={mdl.fileSha256 === mdl.pinnedTrustedSha256 ? 'PASS' : 'FAIL'} />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-subtle)] p-3">
              <span>Tier 0 Seeded 200-Probe Behavioral Fingerprint</span>
              <StatusBadge status={mdl.goldenBatteryPassed === mdl.goldenBatteryTotal ? 'PASS' : 'FAIL'} />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-subtle)] p-3">
              <span>Tier 1 Per-Layer Weight Digest & Tail Statistics</span>
              <StatusBadge status={mdl.declaredAccessTier >= 1 ? (mdl.disposition === 'QUARANTINE' ? 'FAIL' : 'PASS') : 'UNAVAILABLE'} />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-subtle)] p-3">
              <span>Tier 2 Neural Cleanse Trigger Reconstruction</span>
              <StatusBadge status={mdl.declaredAccessTier >= 2 ? (mdl.neuralCleanseAnomalyIndex && mdl.neuralCleanseAnomalyIndex > 2 ? 'FAIL' : 'PASS') : 'UNAVAILABLE'} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ModelAuditHistoryPage() {
  useDocumentTitle('Model Audit History');
  const { state } = useDemoState();
  const table = useTableState<ModelAuditHistoryEntry>({
    items: state.modelHistory,
    initialSortKey: 'auditedAt',
    pageSize: 8,
  });

  const columns: ColumnDef<ModelAuditHistoryEntry>[] = [
    { key: 'time', header: 'Audited At', sortKey: 'auditedAt', render: (r) => <span className="font-mono text-xs">{formatDateTime(r.auditedAt)}</span> },
    {
      key: 'model',
      header: 'Model',
      sortKey: 'modelName',
      render: (r) => (
        <Link to={`/models/${r.modelId}`} className="font-semibold text-[var(--text-primary)] hover:underline">
          {r.modelName}
        </Link>
      ),
    },
    { key: 'tier', header: 'Tier', render: (r) => <span className="font-mono text-xs">Tier {r.accessTier}</span> },
    { key: 'match', header: 'Digest', render: (r) => <StatusBadge status={r.digestMatch ? 'PASS' : 'FAIL'} /> },
    { key: 'disp', header: 'Disposition', sortKey: 'disposition', render: (r) => <StatusBadge status={r.disposition} /> },
    { key: 'sum', header: 'Summary', render: (r) => <span className="text-xs">{r.summary}</span> },
  ];

  return (
    <div>
      <PageHeader title="Model Audit History" description="Recorded model verification runs across declared access tiers." />
      <DemoModeBanner />
      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search by model name, actor, or summary..." />
      </FilterPanel>
      <DataTable
        columns={columns}
        rows={table.pagedItems}
        rowKey={(r) => r.id}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSort={table.toggleSort}
        page={table.page}
        totalPages={table.totalPages}
        totalItems={table.totalItems}
        onPageChange={table.setPage}
      />
    </div>
  );
}
