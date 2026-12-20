import { ArrowRight, Play, ShieldAlert, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDemoState } from '../../app/DemoStateContext';
import { useToast } from '../../app/ToastContext';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dialog } from '../../components/Dialog';
import { Dropdown } from '../../components/Dropdown';
import { FileUploader, type SelectedFilePreview } from '../../components/FileUploader';
import { FilterPanel } from '../../components/FilterPanel';
import { HashDisplay } from '../../components/HashDisplay';
import { ImagePreview } from '../../components/ImagePreview';
import { MetricCard } from '../../components/MetricCard';
import { PageHeader } from '../../components/PageHeader';
import { RiskIndicator } from '../../components/RiskIndicator';
import { SearchFilter } from '../../components/SearchFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTableState } from '../../hooks/useTableState';
import type { DatasetFinding, DatasetFormat, DatasetRecord, DatasetSample } from '../../types';
import { formatDateTime } from '../../utils/format';

export function DatasetManagementPage() {
  useDocumentTitle('Dataset Management');
  const { state } = useDemoState();
  const navigate = useNavigate();
  const [dispFilter, setDispFilter] = useState('ALL');

  const items = dispFilter === 'ALL' ? state.datasets : state.datasets.filter((d) => d.disposition === dispFilter);
  const table = useTableState<DatasetRecord>({ items, initialSortKey: 'lastAuditedAt', pageSize: 6 });

  const columns: ColumnDef<DatasetRecord>[] = [
    {
      key: 'name',
      header: 'Dataset',
      sortKey: 'name',
      render: (d) => (
        <div>
          <Link to={`/datasets/${d.id}`} className="font-semibold text-[var(--text-primary)] hover:underline">
            {d.name}
          </Link>
          <div className="text-xs text-[var(--text-muted)]">{d.format} · {d.classes.length} classes</div>
        </div>
      ),
    },
    { key: 'samples', header: 'Samples', sortKey: 'totalSamples', render: (d) => d.totalSamples.toLocaleString() },
    { key: 'contribs', header: 'Contributors', render: (d) => d.contributors.length },
    { key: 'risk', header: 'Risk', sortKey: 'riskScore', render: (d) => <RiskIndicator score={d.riskScore} /> },
    { key: 'disp', header: 'Disposition', sortKey: 'disposition', render: (d) => <StatusBadge status={d.disposition} /> },
    { key: 'audited', header: 'Last Audited', sortKey: 'lastAuditedAt', render: (d) => <span className="text-xs">{formatDateTime(d.lastAuditedAt)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (d) => (
        <div className="flex justify-end gap-2">
          <Link
            to={`/datasets/${d.id}/audit`}
            className="rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Audit
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dataset Management"
        description="Inspect multi-contributor datasets, sample quality flags, and contributor risk posteriors."
        actions={
          <Link
            to="/datasets/upload"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Upload className="h-3.5 w-3.5" /> Upload Dataset
          </Link>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="data" />

      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search datasets by name or format..." />
        <Dropdown
          label="Disposition"
          value={dispFilter}
          onChange={setDispFilter}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'ACCEPT', label: 'Accept' },
            { value: 'REVIEW', label: 'Review' },
            { value: 'QUARANTINE', label: 'Quarantine' },
          ]}
        />
      </FilterPanel>

      <DataTable
        columns={columns}
        rows={table.pagedItems}
        rowKey={(d) => d.id}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSort={table.toggleSort}
        page={table.page}
        totalPages={table.totalPages}
        totalItems={table.totalItems}
        onPageChange={table.setPage}
        onRowClick={(d) => navigate(`/datasets/${d.id}`)}
      />
    </div>
  );
}

export function DatasetUploadPage() {
  useDocumentTitle('Dataset Upload');
  const { uploadDatasetDemo } = useDemoState();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [format, setFormat] = useState<DatasetFormat>('COCO');
  const [sampleCount, setSampleCount] = useState('240');
  const [contributorId, setContributorId] = useState('Contributor-External-C');
  const [classesRaw, setClassesRaw] = useState('vehicle, pedestrian, cyclist');
  const [selectedFile, setSelectedFile] = useState<SelectedFilePreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Dataset name is required.');
      return;
    }
    const count = Number(sampleCount);
    if (!Number.isFinite(count) || count < 1) {
      setError('Sample count must be a positive integer.');
      return;
    }
    const created = uploadDatasetDemo({
      name: name.trim(),
      format,
      sampleCount: count,
      contributorId: contributorId.trim() || 'Contributor-Demo',
      classes: classesRaw.split(',').map((s) => s.trim()).filter(Boolean),
      fileDigest: selectedFile?.sha256Preview,
    });
    pushToast('Demo Dataset Registered', `${created.name} added to frontend Demo Data store.`, 'success');
    navigate(`/datasets/${created.id}`);
  };

  return (
    <div>
      <PageHeader
        title="Dataset Upload"
        description="Stage a COCO, YOLO, or ImageFolder dataset archive for client-side preview and digest calculation."
      />
      <DemoModeBanner context="Browser upload computes a real client-side SHA-256 preview of the selected file and stores a Demo Data record locally. Server-side Zip-Slip extraction runs in the future backend phase." />
      <WorkflowStepper activeStage="data" />

      <form
        onSubmit={handleSubmit}
        className="mx-auto max-w-2xl space-y-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)]"
      >
        <FileUploader
          accept=".zip,.json,.png,.jpg,.jpeg"
          label="Drop dataset .zip or sample archive here, or click to browse"
          helperText="Computes local SHA-256 preview without uploading to any remote server."
          onSelect={(preview) => {
            setSelectedFile(preview);
            if (!name) setName(preview.name.replace(/\.(zip|json)$/i, ''));
          }}
        />

        {error && (
          <div className="rounded-lg border border-[var(--status-quarantine-border)] bg-[var(--status-quarantine-bg)] px-3 py-2 text-xs text-[var(--status-quarantine-fg)]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Dataset Name *
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., PerimeterTraffic-Batch5"
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Format
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as DatasetFormat)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="COCO">COCO JSON</option>
              <option value="YOLO">YOLO TXT</option>
              <option value="ImageFolder">ImageFolder</option>
              <option value="Manifest">Manifest JSON</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Declared Sample Count
            <input
              type="number"
              min={1}
              value={sampleCount}
              onChange={(e) => setSampleCount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Primary Contributor ID
            <input
              type="text"
              value={contributorId}
              onChange={(e) => setContributorId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>

        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          Classes (comma-separated)
          <input
            type="text"
            value={classesRaw}
            onChange={(e) => setClassesRaw(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Link
            to="/datasets"
            className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            Stage Demo Dataset
          </button>
        </div>
      </form>
    </div>
  );
}

export function DatasetDetailsPage() {
  useDocumentTitle('Dataset Details');
  const { datasetId } = useParams();
  const { state } = useDemoState();
  const ds = state.datasets.find((d) => d.id === datasetId) || state.datasets[0];

  return (
    <div>
      <PageHeader
        title={ds.name}
        description={`${ds.format} dataset · ${ds.totalSamples} samples · Classes: ${ds.classes.join(', ')}`}
        badge={<StatusBadge status={ds.disposition} />}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/datasets/${ds.id}/audit`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              Run Audit View <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/models"
              className="rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Next: Model Registry
            </Link>
          </div>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="data" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard title="Duplicates" value={ds.exactDuplicates + ds.nearDuplicates} subtitle={`${ds.exactDuplicates} exact · ${ds.nearDuplicates} near`} />
        <MetricCard title="Label Anomalies" value={ds.labelAnomalies} subtitle="k-NN neighborhood disagreements" tone={ds.labelAnomalies > 0 ? 'review' : 'accept'} />
        <MetricCard title="OOD Samples" value={ds.oodSamples} subtitle="Beyond robust class core" />
        <MetricCard title="Trigger Suspects" value={ds.triggerSuspects} subtitle="Localized corner/frequency hits" tone={ds.triggerSuspects > 0 ? 'quarantine' : 'accept'} />
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <HashDisplay label="Content SHA-256" value={ds.contentDigestSha256} />
        <HashDisplay label="Images-Only SHA-256" value={ds.imagesOnlyDigestSha256} />
      </div>

      <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
          Contributor Risk Attribution (Beta-Binomial Demo Data)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase">
                <th className="py-2 pr-4">Contributor</th>
                <th className="py-2 pr-4">Samples</th>
                <th className="py-2 pr-4">Flagged</th>
                <th className="py-2 pr-4">Posterior Bad Rate (95% CI)</th>
                <th className="py-2 pr-4">Primary Signal</th>
                <th className="py-2">Disposition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {ds.contributors.map((c) => (
                <tr key={c.contributorId}>
                  <td className="py-2.5 pr-4 font-semibold text-[var(--text-primary)]">{c.contributorId}</td>
                  <td className="py-2.5 pr-4">{c.totalSamples}</td>
                  <td className="py-2.5 pr-4">{c.flaggedSamples}</td>
                  <td className="py-2.5 pr-4 font-mono">
                    {(c.posteriorBadRate * 100).toFixed(1)}% [{(c.credibleInterval[0] * 100).toFixed(1)}%, {(c.credibleInterval[1] * 100).toFixed(1)}%]
                  </td>
                  <td className="py-2.5 pr-4 text-[var(--text-secondary)]">{c.topIssue}</td>
                  <td className="py-2.5"><StatusBadge status={c.disposition} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function DatasetAuditPage() {
  useDocumentTitle('Dataset Audit');
  const { datasetId } = useParams();
  const { state, runDatasetAuditDemo } = useDemoState();
  const { pushToast } = useToast();
  const ds = state.datasets.find((d) => d.id === datasetId) || state.datasets[0];
  const [selectedChecks, setSelectedChecks] = useState<string[]>([
    'Exact & Near-Duplicates',
    'Label Flipping & Confusion',
    'Robust OOD Distance',
    'Spatial & Frequency Trigger Scan',
    'Contributor Beta-Binomial Aggregation',
  ]);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);

  const toggleCheck = (name: string) => {
    setSelectedChecks((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleRun = () => {
    if (selectedChecks.length === 0) {
      pushToast('Select Detectors', 'Enable at least one detector before running a preview.', 'warning');
      return;
    }
    runDatasetAuditDemo(ds.id);
    setLastRunAt(new Date().toISOString());
    pushToast('Demo Audit Refreshed', `Simulated dataset audit completed for ${ds.name}.`, 'info');
  };

  return (
    <div>
      <PageHeader
        title={`Dataset Audit · ${ds.name}`}
        description="Configure detector suites and inspect simulated findings without model retraining."
        badge={<StatusBadge status={ds.disposition} />}
        actions={
          <button
            type="button"
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Play className="h-3.5 w-3.5" /> Run Simulated Audit (Demo)
          </button>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="data" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Detector Configuration</h2>
          <div className="space-y-2.5 text-xs">
            {[
              'Exact & Near-Duplicates',
              'Label Flipping & Confusion',
              'Robust OOD Distance',
              'Spatial & Frequency Trigger Scan',
              'Contributor Beta-Binomial Aggregation',
            ].map((chk) => (
              <label key={chk} className="flex items-center gap-2.5 text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedChecks.includes(chk)}
                  onChange={() => toggleCheck(chk)}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
                <span>{chk}</span>
              </label>
            ))}
          </div>
          {lastRunAt && (
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 text-xs text-[var(--text-muted)]">
              Last Demo Preview Run: {formatDateTime(lastRunAt)}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Audit Result Summary (Demo Data)</h2>
            <Link to="/datasets/findings" className="text-xs font-medium text-[var(--accent-primary-text)] hover:underline">
              Inspect All Findings
            </Link>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Overall Dataset Risk</span>
              <RiskIndicator score={ds.riskScore} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-3">
                <div className="text-[var(--text-muted)]">Exact Dups</div>
                <div className="mt-1 text-base font-semibold">{ds.exactDuplicates}</div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-3">
                <div className="text-[var(--text-muted)]">Near Dups</div>
                <div className="mt-1 text-base font-semibold">{ds.nearDuplicates}</div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-3">
                <div className="text-[var(--text-muted)]">Label Flips</div>
                <div className="mt-1 text-base font-semibold">{ds.labelAnomalies}</div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-3">
                <div className="text-[var(--text-muted)]">Trigger Hits</div>
                <div className="mt-1 text-base font-semibold">{ds.triggerSuspects}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DatasetFindingsPage() {
  useDocumentTitle('Dataset Findings');
  const { state } = useDemoState();
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [selectedFinding, setSelectedFinding] = useState<DatasetFinding | null>(null);

  const items =
    severityFilter === 'ALL'
      ? state.datasetFindings
      : state.datasetFindings.filter((f) => f.severity === severityFilter);

  const table = useTableState<DatasetFinding>({ items, initialSortKey: 'confidence', pageSize: 8 });

  const columns: ColumnDef<DatasetFinding>[] = [
    { key: 'detector', header: 'Detector', sortKey: 'detector', render: (f) => <span className="font-mono text-xs font-semibold">{f.detector}</span> },
    { key: 'contrib', header: 'Contributor', sortKey: 'contributorId', render: (f) => <span className="text-xs font-medium text-[var(--text-primary)]">{f.contributorId}</span> },
    { key: 'reason', header: 'Reason', render: (f) => <span className="text-xs">{f.reason}</span> },
    { key: 'sev', header: 'Severity', sortKey: 'severity', render: (f) => <StatusBadge status={f.severity} /> },
    { key: 'disp', header: 'Disposition', sortKey: 'disposition', render: (f) => <StatusBadge status={f.disposition} /> },
    { key: 'conf', header: 'Confidence', sortKey: 'confidence', render: (f) => <span className="font-mono text-xs">{Math.round(f.confidence * 100)}%</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Dataset Findings"
        description="Per-detector sample and contributor anomalies with inspectable evidence payloads."
        badge={<ShieldAlert className="h-5 w-5 text-[var(--status-quarantine-fg)]" />}
      />
      <DemoModeBanner />
      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search findings by contributor, detector, or reason..." />
        <Dropdown
          label="Severity"
          value={severityFilter}
          onChange={setSeverityFilter}
          options={[
            { value: 'ALL', label: 'All Severities' },
            { value: 'CRITICAL', label: 'Critical' },
            { value: 'HIGH', label: 'High' },
            { value: 'MEDIUM', label: 'Medium' },
            { value: 'LOW', label: 'Low' },
          ]}
        />
      </FilterPanel>

      <DataTable
        columns={columns}
        rows={table.pagedItems}
        rowKey={(f) => f.id}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSort={table.toggleSort}
        page={table.page}
        totalPages={table.totalPages}
        totalItems={table.totalItems}
        onPageChange={table.setPage}
        onRowClick={setSelectedFinding}
      />

      <Dialog
        open={Boolean(selectedFinding)}
        title={selectedFinding ? `${selectedFinding.detector} · ${selectedFinding.attackClass}` : ''}
        description={selectedFinding ? `Contributor: ${selectedFinding.contributorId} · Batch: ${selectedFinding.batchId}` : ''}
        onClose={() => setSelectedFinding(null)}
      >
        {selectedFinding && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              <StatusBadge status={selectedFinding.severity} />
              <StatusBadge status={selectedFinding.disposition} />
            </div>
            <p className="text-sm text-[var(--text-primary)]">{selectedFinding.reason}</p>
            <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 font-mono text-xs">
              {JSON.stringify(selectedFinding.evidence, null, 2)}
            </pre>
          </div>
        )}
      </Dialog>
    </div>
  );
}

export function SampleExplorerPage() {
  useDocumentTitle('Sample Explorer');
  const { state } = useDemoState();
  const [anomalyFilter, setAnomalyFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [activeSample, setActiveSample] = useState<DatasetSample | null>(null);

  const filtered = state.samples.filter((s) => {
    const matchesAnomaly = anomalyFilter === 'ALL' || s.anomalyType === anomalyFilter;
    const q = query.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.filename.toLowerCase().includes(q) ||
      s.contributorId.toLowerCase().includes(q) ||
      s.declaredLabel.toLowerCase().includes(q);
    return matchesAnomaly && matchesSearch;
  });

  return (
    <div>
      <PageHeader
        title="Sample Explorer"
        description="Visual inspection of flagged and baseline image samples with labels, hashes, and detector evidence."
      />
      <DemoModeBanner />
      <FilterPanel>
        <SearchFilter value={query} onChange={setQuery} placeholder="Search by filename, contributor, or label..." />
        <Dropdown
          label="Category"
          value={anomalyFilter}
          onChange={setAnomalyFilter}
          options={[
            { value: 'ALL', label: 'All Samples' },
            { value: 'TRIGGER_PATCH', label: 'Trigger Patch' },
            { value: 'LABEL_FLIP', label: 'Label Flip' },
            { value: 'NEAR_DUPLICATE', label: 'Near-Duplicate' },
            { value: 'OOD', label: 'OOD' },
            { value: 'CLEAN', label: 'Clean' },
          ]}
        />
      </FilterPanel>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((s) => (
          <div
            key={s.id}
            className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]"
          >
            <div>
              <ImagePreview src={s.previewDataUri} alt={s.filename} caption={s.filename} status={s.disposition} />
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">{s.contributorId}</span>
                <span className="font-mono text-[var(--text-muted)]">{s.anomalyType}</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Label: <strong>{s.declaredLabel}</strong> · Neighbor consensus: <strong>{s.predictedNeighborLabel}</strong>
              </div>
              <p className="mt-2 text-xs text-[var(--text-muted)]">{s.evidenceNote}</p>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
              <HashDisplay label="pHash" value={s.phash} />
              <button
                type="button"
                onClick={() => setActiveSample(s)}
                className="text-xs font-semibold text-[var(--accent-primary-text)] hover:underline"
              >
                Inspect
              </button>
            </div>
          </div>
        ))}
      </div>

      <Dialog
        open={Boolean(activeSample)}
        title={activeSample?.filename || ''}
        description={activeSample ? `${activeSample.contributorId} · ${activeSample.batchId}` : ''}
        onClose={() => setActiveSample(null)}
      >
        {activeSample && (
          <div className="space-y-3 text-xs">
            <img
              src={activeSample.previewDataUri}
              alt={activeSample.filename}
              className="w-full rounded-lg border border-[var(--border-subtle)]"
            />
            <div className="flex flex-wrap gap-2">
              <HashDisplay label="SHA-256" value={activeSample.imageSha256} />
              <HashDisplay label="pHash" value={activeSample.phash} />
            </div>
            <p className="text-sm text-[var(--text-primary)]">{activeSample.evidenceNote}</p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
