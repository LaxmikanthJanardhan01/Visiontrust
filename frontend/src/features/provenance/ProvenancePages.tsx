import { ArrowRight, GitBranch, Plus, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useDemoState } from '../../app/DemoStateContext';
import { useToast } from '../../app/ToastContext';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { HashDisplay } from '../../components/HashDisplay';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { Timeline } from '../../components/Timeline';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatDateTime } from '../../utils/format';

export function CustodyHistoryPage() {
  useDocumentTitle('Custody History');
  const { state, appendCustodyHopDemo } = useDemoState();
  const { pushToast } = useToast();

  const [stage, setStage] = useState<'data_collection' | 'labelling' | 'curation' | 'training' | 'deployment'>('deployment');
  const [actorId, setActorId] = useState(state.actors[0]?.actorId || 'Auditor-Primary');
  const [outputDigest, setOutputDigest] = useState('44556677889900aabbccddeeff11223344556677889900aabbccddeeff112233');
  const [description, setDescription] = useState('Reviewed custody handoff before deployment.');

  const handleAddHop = (e: FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !outputDigest.trim()) {
      pushToast('Missing Fields', 'Provide both an output digest and handoff description.', 'warning');
      return;
    }
    appendCustodyHopDemo({
      chainId: 'chain-urban-v3',
      stage,
      actorId,
      outputDigest: outputDigest.trim(),
      description: description.trim(),
    });
    pushToast('Custody Hop Appended (Demo)', `Added hop for ${actorId} at stage ${stage}.`, 'success');
  };

  return (
    <div>
      <PageHeader
        title="Custody History"
        description="Multi-organization signed handoff sequence from collection through labelling, training, and deployment."
        actions={
          <Link
            to="/provenance/verify"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            Verify Provenance <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="provenance" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Timeline
            entries={state.custodyHops.map((h) => ({
              id: `${h.chainId}-${h.hopIndex}`,
              title: `Hop #${h.hopIndex} · ${h.stage} (${h.actorId})`,
              timestamp: formatDateTime(h.timestampUtc),
              status: h.signatureValid && h.handoffMatched ? 'VALID' : 'QUARANTINE',
              description: h.description,
              meta: (
                <div className="flex flex-wrap gap-2">
                  <HashDisplay label="Input" value={h.inputDigest} />
                  <HashDisplay label="Output" value={h.outputDigest} />
                  <StatusBadge status={h.handoffMatched ? 'PASS' : 'FAIL'} />
                </div>
              ),
            }))}
          />
        </div>

        <form
          onSubmit={handleAddHop}
          className="h-fit space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]"
        >
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Append Demo Custody Hop</h2>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Stage
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as typeof stage)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
            >
              <option value="data_collection">data_collection</option>
              <option value="labelling">labelling</option>
              <option value="curation">curation</option>
              <option value="training">training</option>
              <option value="deployment">deployment</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Signing Actor
            <select
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
            >
              {state.actors.map((a) => (
                <option key={a.actorId} value={a.actorId}>{a.actorId}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Output Digest (SHA-256)
            <input
              type="text"
              value={outputDigest}
              onChange={(e) => setOutputDigest(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Description
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            />
          </label>
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Plus className="h-3.5 w-3.5" /> Record Demo Hop
          </button>
        </form>
      </div>
    </div>
  );
}

export function DatasetLineagePage() {
  useDocumentTitle('Dataset Lineage');
  const { state } = useDemoState();
  const [selectedRoot, setSelectedRoot] = useState('ThirdParty-AnnotatorB');

  const compromisedChain = selectedRoot === 'ThirdParty-AnnotatorB';
  const relevantEdges = state.lineageEdges.filter((e) =>
    compromisedChain
      ? ['ThirdParty-AnnotatorB', 'batch-2026-12-b4', 'ds-urban-v3', 'mdl-resnet18-cand'].includes(e.from)
      : ['NorthGrid-Sensor', 'ds-clean-ref-v2', 'mdl-mobilenet-v3'].includes(e.from)
  );

  return (
    <div>
      <PageHeader
        title="Dataset Lineage & Blast Radius"
        description="Trace contributor batches forward to datasets, trained models, and downstream inference outputs."
        badge={<GitBranch className="h-5 w-5 text-[var(--accent-primary-text)]" />}
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="provenance" />

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
        <span className="text-xs font-semibold text-[var(--text-secondary)]">Select Lineage Root:</span>
        {['ThirdParty-AnnotatorB', 'NorthGrid-Sensor'].map((root) => (
          <button
            key={root}
            type="button"
            onClick={() => setSelectedRoot(root)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              selectedRoot === root
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary-text)]'
                : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            {root}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)]">
        <h2 className="mb-4 text-sm font-semibold text-[var(--text-primary)]">
          Recorded Asset Dependency Path (Demo Data)
        </h2>
        <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center md:overflow-x-auto pb-2">
          {relevantEdges.map((edge, idx) => {
            const fromNode = state.lineageNodes.find((n) => n.id === edge.from);
            const toNode = state.lineageNodes.find((n) => n.id === edge.to);
            return (
              <div key={`${edge.from}-${edge.to}`} className="flex flex-col md:flex-row md:items-center gap-2">
                {idx === 0 && fromNode && (
                  <div className="min-w-[180px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="uppercase text-[10px] text-[var(--text-muted)]">{fromNode.type}</span>
                      <StatusBadge status={fromNode.disposition} />
                    </div>
                    <div className="mt-1 font-semibold text-[var(--text-primary)]">{fromNode.label}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{fromNode.meta}</div>
                  </div>
                )}
                <div className="flex items-center justify-center px-1 text-[11px] font-mono text-[var(--text-muted)]">
                  <ArrowRight className="h-4 w-4 text-[var(--accent-primary)]" />
                </div>
                {toNode && (
                  <div className="min-w-[180px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="uppercase text-[10px] text-[var(--text-muted)]">{toNode.type}</span>
                      <StatusBadge status={toNode.disposition} />
                    </div>
                    <div className="mt-1 font-semibold text-[var(--text-primary)]">{toNode.label}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{toNode.meta}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ModelLineagePage() {
  useDocumentTitle('Model Lineage');
  const { state } = useDemoState();

  return (
    <div>
      <PageHeader
        title="Model Lineage"
        description="Upstream training datasets and downstream inference streams bound to each enrolled model."
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="provenance" />

      <div className="space-y-4">
        {state.models.map((m) => {
          const upstream = state.lineageEdges.filter((e) => e.to === m.id);
          const downstream = state.lineageEdges.filter((e) => e.from === m.id);
          return (
            <div key={m.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link to={`/models/${m.id}`} className="text-sm font-semibold text-[var(--text-primary)] hover:underline">
                    {m.name} v{m.version}
                  </Link>
                  <div className="text-xs text-[var(--text-muted)]">{m.format} · Tier {m.declaredAccessTier}</div>
                </div>
                <StatusBadge status={m.disposition} />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-3">
                  <div className="font-semibold text-[var(--text-muted)]">Upstream Sources</div>
                  <div className="mt-1 text-[var(--text-primary)]">
                    {upstream.length ? upstream.map((u) => `${u.from} (${u.relation})`).join(', ') : 'No linked upstream dataset in demo DAG'}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-3">
                  <div className="font-semibold text-[var(--text-muted)]">Downstream Inferences</div>
                  <div className="mt-1 text-[var(--text-primary)]">
                    {downstream.length ? downstream.map((d) => `${d.to} (${d.relation})`).join(', ') : 'No linked inferences recorded'}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ProvenanceVerificationPage() {
  useDocumentTitle('Provenance Verification');
  const { state } = useDemoState();
  const { pushToast } = useToast();
  const [checked, setChecked] = useState(false);

  const brokenHops = state.custodyHops.filter((h) => !h.handoffMatched || !h.signatureValid);
  const tamperedBlocks = state.ledgerBlocks.filter((b) => b.status !== 'VALID');

  const handleVerify = () => {
    setChecked(true);
    pushToast(
      'Simulated Provenance Check Complete',
      `Detected ${brokenHops.length} custody handoff mismatch(es) and ${tamperedBlocks.length} tampered ledger block(s) in Demo Data.`,
      brokenHops.length || tamperedBlocks.length ? 'warning' : 'info'
    );
  };

  return (
    <div>
      <PageHeader
        title="Provenance Verification"
        description="Unified end-to-end check across custody handoffs, inference receipts, and append-only ledger integrity."
        badge={checked ? <StatusBadge status={brokenHops.length || tamperedBlocks.length ? 'DEMO_FAIL' : 'DEMO_PASS'} /> : <StatusBadge status="UNAVAILABLE" />}
        actions={
          <button
            type="button"
            onClick={handleVerify}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <ShieldCheck className="h-4 w-4" /> Run Simulated Chain Check
          </button>
        }
      />
      <DemoModeBanner context="Simulated chain check evaluates local Demo Data continuity only. It is not a live cryptographic proof." />
      <WorkflowStepper activeStage="provenance" />

      {!checked ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          Click <strong>Run Simulated Chain Check</strong> to evaluate custody hops, receipt nonces, and ledger blocks in Demo Data.
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] text-xs">
          <div className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-subtle)] p-3">
            <span>Multi-Org Custody Handoff Digests ({state.custodyHops.length} hops)</span>
            <StatusBadge status={brokenHops.length === 0 ? 'DEMO_PASS' : 'DEMO_FAIL'} />
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-subtle)] p-3">
            <span>Append-Only Ledger Blocks ({state.ledgerBlocks.length} blocks)</span>
            <StatusBadge status={tamperedBlocks.length === 0 ? 'DEMO_PASS' : 'DEMO_FAIL'} />
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-subtle)] p-3">
            <span>Inference Receipts Replay/Signature State ({state.receipts.length} receipts)</span>
            <StatusBadge status={state.receipts.some((r) => r.tamperedFieldDemo) ? 'DEMO_FAIL' : 'DEMO_PASS'} />
          </div>
        </div>
      )}
    </div>
  );
}
