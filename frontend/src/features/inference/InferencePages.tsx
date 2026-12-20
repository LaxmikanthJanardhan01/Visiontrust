import { ArrowRight, Play, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDemoState } from '../../app/DemoStateContext';
import { useToast } from '../../app/ToastContext';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dropdown } from '../../components/Dropdown';
import { FileUploader, type SelectedFilePreview } from '../../components/FileUploader';
import { FilterPanel } from '../../components/FilterPanel';
import { HashDisplay } from '../../components/HashDisplay';
import { ImagePreview } from '../../components/ImagePreview';
import { PageHeader } from '../../components/PageHeader';
import { SearchFilter } from '../../components/SearchFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTableState } from '../../hooks/useTableState';
import type { InferenceReceipt, InferenceRecord, ReceiptVerificationResult } from '../../types';
import { formatDateTime } from '../../utils/format';

export function InferenceConsolePage() {
  useDocumentTitle('Inference Console');
  const { state, runInferenceDemo } = useDemoState();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [modelId, setModelId] = useState(state.models[0]?.id || '');
  const [streamId, setStreamId] = useState('cam-north-gate-01');
  const [filename, setFilename] = useState('sample_frame_demo.png');
  const [predictedLabel, setPredictedLabel] = useState('vehicle');
  const [confidence, setConfidence] = useState('0.94');
  const [uploadedPreview, setUploadedPreview] = useState<SelectedFilePreview | null>(null);
  const [lastCreatedReceiptId, setLastCreatedReceiptId] = useState<string | null>(null);

  const handleRun = (e: FormEvent) => {
    e.preventDefault();
    const confNum = Math.max(0.05, Math.min(0.999, Number(confidence) || 0.94));
    const { receipt } = runInferenceDemo({
      modelId,
      streamId: streamId.trim() || 'cam-north-gate-01',
      filename: uploadedPreview?.name || filename.trim() || 'sample_frame_demo.png',
      predictedLabel,
      confidence: confNum,
    });
    setLastCreatedReceiptId(receipt.receiptId);
    pushToast('Demo Inference Receipt Issued', `Receipt ${receipt.receiptId} appended to demo stream.`, 'success');
  };

  return (
    <div>
      <PageHeader
        title="Inference Console"
        description="Execute simulated inference and generate cryptographically bound Demo Data receipts."
        actions={
          <Link
            to="/inference/verify"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Receipt Verification <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />
      <DemoModeBanner context="Simulated inference emits a Demo Data receipt structure binding input, model, preprocessing config, inference config, output, nonce, and sequence." />
      <WorkflowStepper activeStage="inference" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form
          onSubmit={handleRun}
          className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]"
        >
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Input & Model Configuration</h2>

          <FileUploader
            accept=".png,.jpg,.jpeg,.webp"
            label="Optional: drop an image for local SHA-256 & visual preview"
            onSelect={(p) => {
              setUploadedPreview(p);
              setFilename(p.name);
            }}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Enrolled Model
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {state.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.disposition})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Stream Identifier
              <input
                type="text"
                value={streamId}
                onChange={(e) => setStreamId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Simulated Label
              <select
                value={predictedLabel}
                onChange={(e) => setPredictedLabel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="vehicle">vehicle</option>
                <option value="pedestrian">pedestrian</option>
                <option value="truck">truck</option>
                <option value="bicycle">bicycle</option>
                <option value="traffic_sign">traffic_sign</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Simulated Confidence
              <input
                type="number"
                step="0.01"
                min="0.05"
                max="0.99"
                value={confidence}
                onChange={(e) => setConfidence(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Play className="h-3.5 w-3.5" /> Execute Simulated Inference
          </button>
        </form>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Latest Generated Demo Receipt
          </h2>
          {lastCreatedReceiptId ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg border border-[var(--status-neutral-border)] bg-[var(--bg-surface-subtle)] p-3">
                <div className="font-semibold text-[var(--text-primary)]">
                  Receipt {lastCreatedReceiptId} (Demo Data)
                </div>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Created in frontend demo store. Inspect the receipt fields or run simulated verification.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/inference/receipts/${lastCreatedReceiptId}`)}
                  className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  View Receipt Details
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/inference/verify?receiptId=${lastCreatedReceiptId}`)}
                  className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
                >
                  Simulate Verification
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Submit the form to create a new simulated inference record and receipt, or browse existing records in{' '}
              <Link to="/inference/history" className="text-[var(--accent-primary-text)] hover:underline">
                Inference History
              </Link>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function InferenceHistoryPage() {
  useDocumentTitle('Inference History');
  const { state } = useDemoState();
  const table = useTableState<InferenceRecord>({
    items: state.inferenceRecords,
    initialSortKey: 'sequenceNumber',
    pageSize: 6,
  });

  const columns: ColumnDef<InferenceRecord>[] = [
    { key: 'seq', header: 'Seq', sortKey: 'sequenceNumber', render: (r) => <span className="font-mono text-xs">#{r.sequenceNumber}</span> },
    {
      key: 'preview',
      header: 'Frame',
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <img src={r.inputPreviewUri} alt={r.inputFilename} className="h-9 w-12 rounded border border-[var(--border-subtle)] object-cover" />
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">{r.inputFilename}</div>
            <div className="text-[11px] text-[var(--text-muted)]">{r.streamId}</div>
          </div>
        </div>
      ),
    },
    { key: 'model', header: 'Model', sortKey: 'modelName', render: (r) => <span className="text-xs">{r.modelName}</span> },
    {
      key: 'pred',
      header: 'Prediction',
      render: (r) => (
        <span className="font-mono text-xs">
          {r.predictions[0]?.label} ({Math.round((r.predictions[0]?.confidence || 0) * 100)}%)
        </span>
      ),
    },
    {
      key: 'rcpt',
      header: 'Receipt',
      render: (r) => (
        <Link to={`/inference/receipts/${r.receiptId}`} className="font-mono text-xs text-[var(--accent-primary-text)] hover:underline">
          {r.receiptId}
        </Link>
      ),
    },
    { key: 'disp', header: 'Disposition', sortKey: 'disposition', render: (r) => <StatusBadge status={r.disposition} /> },
  ];

  return (
    <div>
      <PageHeader title="Inference History" description="Executed inference frames linked to models and signed receipts." />
      <DemoModeBanner />
      <WorkflowStepper activeStage="inference" />
      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search by frame, stream, model, or receipt..." />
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

export function InferenceReceiptsPage() {
  useDocumentTitle('Inference Receipts');
  const { state } = useDemoState();
  const navigate = useNavigate();
  const [nonceFilter, setNonceFilter] = useState('ALL');

  const items =
    nonceFilter === 'ALL' ? state.receipts : state.receipts.filter((r) => r.nonceStatus === nonceFilter);
  const table = useTableState<InferenceReceipt>({ items, initialSortKey: 'sequenceNumber', pageSize: 6 });

  const columns: ColumnDef<InferenceReceipt>[] = [
    { key: 'id', header: 'Receipt ID', sortKey: 'receiptId', render: (r) => <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">{r.receiptId}</span> },
    { key: 'seq', header: 'Seq', sortKey: 'sequenceNumber', render: (r) => <span className="font-mono text-xs">#{r.sequenceNumber}</span> },
    { key: 'nonce', header: 'Nonce State', sortKey: 'nonceStatus', render: (r) => <StatusBadge status={r.nonceStatus} /> },
    { key: 'hash', header: 'Receipt Hash', render: (r) => <HashDisplay value={r.receiptHash} /> },
    { key: 'ts', header: 'Timestamp', sortKey: 'timestampUtc', render: (r) => <span className="text-xs">{formatDateTime(r.timestampUtc)}</span> },
    {
      key: 'act',
      header: 'Verify',
      align: 'right',
      render: (r) => (
        <Link
          to={`/inference/verify?receiptId=${r.receiptId}`}
          onClick={(e) => e.stopPropagation()}
          className="rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          Verify
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Inference Receipts" description="Canonical JSON receipts binding input, model, config, output, and nonces." />
      <DemoModeBanner />
      <WorkflowStepper activeStage="inference" />
      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search receipt ID, nonce, or signer..." />
        <Dropdown
          label="Nonce Status"
          value={nonceFilter}
          onChange={setNonceFilter}
          options={[
            { value: 'ALL', label: 'All States' },
            { value: 'ISSUED', label: 'Issued' },
            { value: 'AUTHENTICATED', label: 'Authenticated' },
            { value: 'REPLAY_BLOCKED', label: 'Replay Blocked' },
          ]}
        />
      </FilterPanel>
      <DataTable
        columns={columns}
        rows={table.pagedItems}
        rowKey={(r) => r.receiptId}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSort={table.toggleSort}
        page={table.page}
        totalPages={table.totalPages}
        totalItems={table.totalItems}
        onPageChange={table.setPage}
        onRowClick={(r) => navigate(`/inference/receipts/${r.receiptId}`)}
      />
    </div>
  );
}

export function ReceiptDetailsPage() {
  useDocumentTitle('Receipt Details');
  const { receiptId } = useParams();
  const { state } = useDemoState();
  const receipt = state.receipts.find((r) => r.receiptId === receiptId) || state.receipts[0];
  const linkedRecord = state.inferenceRecords.find((ir) => ir.receiptId === receipt.receiptId);

  return (
    <div>
      <PageHeader
        title={`Receipt · ${receipt.receiptId}`}
        description={`Stream ${receipt.streamId} · Sequence #${receipt.sequenceNumber} · Signer ${receipt.signerActorId}`}
        badge={<StatusBadge status={receipt.nonceStatus} />}
        actions={
          <Link
            to={`/inference/verify?receiptId=${receipt.receiptId}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            Open Verification Simulator <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="inference" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Cryptographic Bindings (Demo Data)</h2>
          <div className="flex flex-col gap-2">
            <HashDisplay label="Input SHA-256" value={receipt.inputSha256} />
            <HashDisplay label="Input pHash" value={receipt.inputPhash} />
            <HashDisplay label="Model SHA-256" value={receipt.modelDigestSha256} />
            <HashDisplay label="Preproc Hash" value={receipt.preprocConfigHash} />
            <HashDisplay label="Inference Hash" value={receipt.inferenceConfigHash} />
            <HashDisplay label="Output SHA-256" value={receipt.outputSha256} />
            <HashDisplay label="Nonce" value={receipt.nonce} />
            <HashDisplay label="Prev Receipt" value={receipt.prevReceiptHash} />
            <HashDisplay label="Signature" value={receipt.signatureHex} />
          </div>
          {linkedRecord && (
            <ImagePreview
              src={linkedRecord.inputPreviewUri}
              alt={linkedRecord.inputFilename}
              caption={linkedRecord.inputFilename}
              status={linkedRecord.disposition}
            />
          )}
        </div>

        <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Canonical Receipt JSON Payload</h2>
          <pre className="max-h-[540px] overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 font-mono text-xs text-[var(--text-primary)]">
            {JSON.stringify(receipt, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}

export function ReceiptVerificationPage() {
  useDocumentTitle('Receipt Verification');
  const { state, simulateReceiptVerificationDemo } = useDemoState();
  const [searchParams] = useSearchParams();
  const { pushToast } = useToast();

  const initialReceipt = searchParams.get('receiptId') || state.receipts[0]?.receiptId || '';
  const [selectedReceiptId, setSelectedReceiptId] = useState(initialReceipt);
  const [tamperScenario, setTamperScenario] = useState('NONE');
  const [result, setResult] = useState<ReceiptVerificationResult | null>(null);

  const handleVerify = () => {
    const res = simulateReceiptVerificationDemo(selectedReceiptId, tamperScenario);
    setResult(res);
    pushToast(
      res.overallStatus === 'DEMO_PASS' ? 'Simulated Verification Passed' : 'Simulated Tamper Detected',
      res.summary,
      res.overallStatus === 'DEMO_PASS' ? 'info' : 'warning'
    );
  };

  return (
    <div>
      <PageHeader
        title="Receipt Verification"
        description="Simulate field-by-field verification of canonical hashes, pinned Ed25519 signature, nonces, and chain links."
        badge={result ? <StatusBadge status={result.overallStatus} /> : <StatusBadge status="UNAVAILABLE" />}
      />
      <DemoModeBanner context="Verification results here are simulated in the browser (Demo Data). Real cryptographic verification requires the backend key manager and persistent nonce store." />
      <WorkflowStepper activeStage="inference" />

      <div className="mb-5 flex flex-wrap items-end gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Target Receipt
          <select
            value={selectedReceiptId}
            onChange={(e) => {
              setSelectedReceiptId(e.target.value);
              setResult(null);
            }}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            {state.receipts.map((r) => (
              <option key={r.receiptId} value={r.receiptId}>
                {r.receiptId} (Seq #{r.sequenceNumber} · {r.nonceStatus})
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Tamper Simulation Fault
          <select
            value={tamperScenario}
            onChange={(e) => setTamperScenario(e.target.value)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="NONE">None (Inspect Stored State)</option>
            <option value="INPUT">Mutate Input Image Bytes</option>
            <option value="MODEL">Substitute Model Digest</option>
            <option value="OUTPUT">Alter Output Prediction</option>
            <option value="CONFIG">Modify Preprocessing Config</option>
            <option value="REPLAY">Replay Used Nonce</option>
            <option value="UNTRUSTED_KEY">Untrusted Signer Public Key</option>
          </select>
        </label>

        <button
          type="button"
          onClick={handleVerify}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <ShieldCheck className="h-4 w-4" /> Run Simulated Verification
        </button>
      </div>

      {!result ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          No verification has been executed yet for this selection. Choose a receipt and click{' '}
          <strong>Run Simulated Verification</strong>.
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">{result.summary}</h2>
              <p className="text-xs text-[var(--text-muted)]">Simulated run at {formatDateTime(result.verifiedAtUtc)}</p>
            </div>
            <StatusBadge status={result.overallStatus} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] uppercase text-[var(--text-muted)]">
                  <th className="py-2 pr-4">Control</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Expected</th>
                  <th className="py-2 pr-4">Observed</th>
                  <th className="py-2">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {result.checks.map((c) => (
                  <tr key={c.field}>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-[var(--text-primary)]">{c.field}</td>
                    <td className="py-2.5 pr-4"><StatusBadge status={c.status} /></td>
                    <td className="py-2.5 pr-4 font-mono">{c.expected}</td>
                    <td className="py-2.5 pr-4 font-mono">{c.observed}</td>
                    <td className="py-2.5 text-[var(--text-secondary)]">{c.detail}</td>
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
