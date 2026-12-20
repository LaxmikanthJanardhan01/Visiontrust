import { CheckCircle2, Download, Lock, Plus, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDemoState } from '../../app/DemoStateContext';
import { useToast } from '../../app/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dropdown } from '../../components/Dropdown';
import { FilterPanel } from '../../components/FilterPanel';
import { HashDisplay } from '../../components/HashDisplay';
import { PageHeader } from '../../components/PageHeader';
import { SearchFilter } from '../../components/SearchFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTableState } from '../../hooks/useTableState';
import type { LedgerBlock } from '../../types';
import { downloadTextFile } from '../../utils/download';
import { formatDateTime } from '../../utils/format';

export function LedgerExplorerPage() {
  useDocumentTitle('Ledger Explorer');
  const { state, toggleLedgerTamperDemo } = useDemoState();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [eventFilter, setEventFilter] = useState('ALL');
  const [tamperTarget, setTamperTarget] = useState<LedgerBlock | null>(null);

  const items =
    eventFilter === 'ALL'
      ? state.ledgerBlocks
      : state.ledgerBlocks.filter((b) => b.eventType === eventFilter);
  const table = useTableState<LedgerBlock>({ items, initialSortKey: 'blockIndex', initialSortDir: 'asc', pageSize: 8 });

  const brokenCount = state.ledgerBlocks.filter((b) => b.status !== 'VALID').length;

  const columns: ColumnDef<LedgerBlock>[] = [
    { key: 'idx', header: 'Block', sortKey: 'blockIndex', render: (b) => <span className="font-mono text-xs font-semibold">#{b.blockIndex}</span> },
    { key: 'type', header: 'Event Type', sortKey: 'eventType', render: (b) => <span className="font-mono text-xs">{b.eventType}</span> },
    { key: 'asset', header: 'Asset Ref', render: (b) => <span className="font-mono text-xs">{b.assetRef}</span> },
    { key: 'hash', header: 'Block Hash', render: (b) => <HashDisplay value={b.blockHash} /> },
    { key: 'status', header: 'Integrity', sortKey: 'status', render: (b) => <StatusBadge status={b.status} /> },
    {
      key: 'act',
      header: 'Demo Tamper',
      align: 'right',
      render: (b) =>
        b.blockIndex > 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setTamperTarget(b);
            }}
            className="rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            {b.status === 'VALID' ? 'Simulate Tamper' : 'Restore'}
          </button>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">Genesis</span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Ledger Explorer"
        description="Append-only hash-chained audit ledger with Ed25519 block signatures and tamper localization."
        badge={<StatusBadge status={brokenCount === 0 ? 'VALID' : 'TAMPERED_DEMO'} />}
        actions={
          <Link
            to="/ledger/checkpoints"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <Lock className="h-3.5 w-3.5" /> Merkle Checkpoints
          </Link>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="provenance" />

      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search blocks by event, actor, or hash..." />
        <Dropdown
          label="Event"
          value={eventFilter}
          onChange={setEventFilter}
          options={[
            { value: 'ALL', label: 'All Events' },
            { value: 'GENESIS', label: 'GENESIS' },
            { value: 'MODEL_ENROLLED', label: 'MODEL_ENROLLED' },
            { value: 'DATASET_AUDITED', label: 'DATASET_AUDITED' },
            { value: 'MODEL_AUDITED', label: 'MODEL_AUDITED' },
            { value: 'INFERENCE_RECORDED', label: 'INFERENCE_RECORDED' },
          ]}
        />
      </FilterPanel>

      <DataTable
        columns={columns}
        rows={table.pagedItems}
        rowKey={(b) => String(b.blockIndex)}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSort={table.toggleSort}
        page={table.page}
        totalPages={table.totalPages}
        totalItems={table.totalItems}
        onPageChange={table.setPage}
        onRowClick={(b) => navigate(`/ledger/blocks/${b.blockIndex}`)}
      />

      <ConfirmDialog
        open={Boolean(tamperTarget)}
        title={tamperTarget?.status === 'VALID' ? `Simulate Tampering on Block #${tamperTarget?.blockIndex}?` : `Restore Block #${tamperTarget?.blockIndex}?`}
        message={
          tamperTarget?.status === 'VALID'
            ? 'This Demo Data simulation marks the selected block as tampered so you can observe hash-chain break detection across the UI.'
            : 'Restores the demo block back to its valid state.'
        }
        confirmLabel={tamperTarget?.status === 'VALID' ? 'Simulate Tamper' : 'Restore Block'}
        destructive={tamperTarget?.status === 'VALID'}
        onCancel={() => setTamperTarget(null)}
        onConfirm={() => {
          if (tamperTarget) {
            toggleLedgerTamperDemo(tamperTarget.blockIndex);
            pushToast(
              tamperTarget.status === 'VALID' ? 'Simulated Block Tampering' : 'Demo Block Restored',
              `Block #${tamperTarget.blockIndex} updated in Demo Data.`,
              tamperTarget.status === 'VALID' ? 'warning' : 'success'
            );
          }
          setTamperTarget(null);
        }}
      />
    </div>
  );
}

export function LedgerBlockDetailsPage() {
  useDocumentTitle('Ledger Block Details');
  const { blockIndex } = useParams();
  const { state } = useDemoState();
  const idx = Number(blockIndex);
  const block = state.ledgerBlocks.find((b) => b.blockIndex === idx) || state.ledgerBlocks[0];

  return (
    <div>
      <PageHeader
        title={`Ledger Block #${block.blockIndex}`}
        description={`${block.eventType} · Actor ${block.actorId} · ${formatDateTime(block.timestampUtc)}`}
        badge={<StatusBadge status={block.status} />}
      />
      <DemoModeBanner />
      <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap gap-2.5">
          <HashDisplay label="Previous Hash" value={block.prevHash} />
          <HashDisplay label="Payload Hash" value={block.payloadHash} />
          <HashDisplay label="Block Hash" value={block.blockHash} />
          <HashDisplay label="Signature" value={block.signatureHex} />
        </div>
        <div>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Block Payload Summary (Demo Data)
          </h2>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 font-mono text-xs">
            {JSON.stringify(block.payloadSummary, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}

export function MerkleCheckpointsPage() {
  useDocumentTitle('Merkle Checkpoints');
  const { state, createCheckpointDemo } = useDemoState();
  const { pushToast } = useToast();

  const handleExport = (ckptId: string) => {
    const ckpt = state.merkleCheckpoints.find((c) => c.checkpointId === ckptId);
    if (!ckpt) return;
    downloadTextFile(
      `${ckpt.checkpointId}-demo.json`,
      JSON.stringify({ isDemo: true, ...ckpt }, null, 2),
      'application/json'
    );
    pushToast('Checkpoint Downloaded (Demo)', `Exported ${ckpt.checkpointId}-demo.json`, 'success');
  };

  return (
    <div>
      <PageHeader
        title="Merkle Checkpoints"
        description="Signed batch Merkle roots and O(log N) inclusion proofs for offline out-of-band witnessing."
        actions={
          <button
            type="button"
            onClick={() => {
              createCheckpointDemo();
              pushToast('Demo Checkpoint Created', 'New Merkle root snapshot appended to Demo Data.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Plus className="h-3.5 w-3.5" /> Create Demo Checkpoint
          </button>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="provenance" />

      <div className="space-y-4">
        {state.merkleCheckpoints.map((ckpt) => (
          <div key={ckpt.checkpointId} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">{ckpt.checkpointId}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Blocks #{ckpt.firstBlockIndex}–#{ckpt.lastBlockIndex} ({ckpt.leafCount} leaves) · Signed by {ckpt.signedByActorId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleExport(ckpt.checkpointId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <Download className="h-3.5 w-3.5" /> Export JSON (Demo)
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <HashDisplay label="Merkle Root" value={ckpt.merkleRoot} />
              <HashDisplay label="Signature" value={ckpt.signatureHex} />
            </div>
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">
                Sample Inclusion Proof (Block #{ckpt.sampleInclusionProof.targetBlockIndex})
              </div>
              <div className="mt-2 space-y-1 font-mono">
                {ckpt.sampleInclusionProof.path.map((step, idx) => (
                  <div key={idx} className="text-[var(--text-secondary)]">
                    [{step.direction}] {step.siblingHash}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TrustPassportPage() {
  useDocumentTitle('Trust Passport');
  const { state } = useDemoState();
  const { pushToast } = useToast();
  const passport = state.passports[0];
  const [simVerified, setSimVerified] = useState<'NOT_RUN' | 'DEMO_PASS'>('NOT_RUN');

  const handleDownload = () => {
    downloadTextFile(
      `${passport.passportId}-demo.json`,
      JSON.stringify(passport, null, 2),
      'application/json'
    );
    pushToast('Trust Passport Exported (Demo)', `Downloaded ${passport.passportId}-demo.json`, 'success');
  };

  return (
    <div>
      <PageHeader
        title={`Trust Passport · ${passport.passportId}`}
        description="Consolidated lifecycle attestation artifact summarizing evidence, limitations, and recommended disposition."
        badge={<StatusBadge status={passport.overallDisposition} />}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSimVerified('DEMO_PASS');
                pushToast('Simulated Passport Check', 'Demo Data digest structure verified locally (not a backend Ed25519 proof).', 'info');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Simulate Offline Check
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              <Download className="h-3.5 w-3.5" /> Export Passport JSON (Demo)
            </button>
          </div>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="report" />

      <div className="space-y-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Executive Summary (Demo Data)
            </div>
            <p className="mt-1 text-sm text-[var(--text-primary)]">{passport.executiveSummary}</p>
          </div>
          <div className="text-right">
            <div className="text-xs text-[var(--text-muted)]">Simulated Check Status</div>
            <StatusBadge status={simVerified === 'DEMO_PASS' ? 'DEMO_PASS' : 'UNAVAILABLE'} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {Object.entries(passport.moduleDispositions).map(([mod, disp]) => (
            <div key={mod} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 text-center">
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">{mod}</div>
              <div className="mt-1.5"><StatusBadge status={disp} /></div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
          <div className="rounded-lg border border-[var(--border-subtle)] p-4">
            <h3 className="font-semibold text-[var(--text-primary)]">Coverage & Scope</h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
              {passport.coverageStatement.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
          <div className="rounded-lg border border-[var(--status-review-border)] bg-[var(--status-review-bg)] p-4">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--status-review-fg)]">
              <ShieldAlert className="h-4 w-4" /> Explicit Limitations
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
              {passport.limitations.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 border-t border-[var(--border-subtle)] pt-4">
          <HashDisplay label="Passport Digest" value={passport.passportDigest} />
          <HashDisplay label="Signer Key" value={passport.pinnedPublicKeyFingerprint} />
          <HashDisplay label="Signature" value={passport.signatureHex} />
        </div>
      </div>
    </div>
  );
}
