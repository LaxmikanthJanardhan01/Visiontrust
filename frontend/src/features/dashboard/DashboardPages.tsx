import { ArrowRight, Cpu, Database, FileCheck2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDemoState } from '../../app/DemoStateContext';
import { ChartCard } from '../../components/ChartCard';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dropdown } from '../../components/Dropdown';
import { FilterPanel } from '../../components/FilterPanel';
import { MetricCard } from '../../components/MetricCard';
import { PageHeader } from '../../components/PageHeader';
import { RiskIndicator } from '../../components/RiskIndicator';
import { SearchFilter } from '../../components/SearchFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { Timeline } from '../../components/Timeline';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTableState } from '../../hooks/useTableState';
import { useThemeTokens } from '../../hooks/useThemeTokens';
import type { ActivityEvent } from '../../types';
import { formatDateTime } from '../../utils/format';
import { useState } from 'react';

export function DashboardOverviewPage() {
  useDocumentTitle('Dashboard Overview');
  const { state } = useDemoState();
  const chart = useThemeTokens();

  const quarantinedDatasets = state.datasets.filter((d) => d.disposition === 'QUARANTINE').length;
  const quarantinedModels = state.models.filter((m) => m.disposition === 'QUARANTINE').length;
  const tamperedReceipts = state.receipts.filter((r) => Boolean(r.tamperedFieldDemo) || r.nonceStatus === 'REPLAY_BLOCKED').length;
  const validBlocks = state.ledgerBlocks.filter((b) => b.status === 'VALID').length;

  const datasetChartData = state.datasets.map((d) => ({
    name: d.name.slice(0, 18),
    Duplicates: d.exactDuplicates + d.nearDuplicates,
    Labels: d.labelAnomalies,
    Triggers: d.triggerSuspects,
    OOD: d.oodSamples,
  }));

  const modulePostureData = [
    { module: 'Data', score: 84 },
    { module: 'Model', score: 78 },
    { module: 'Inference', score: 66 },
    { module: 'Shift', score: 52 },
    { module: 'Provenance', score: 75 },
  ];

  return (
    <div>
      <PageHeader
        title="Assurance Overview"
        description="End-to-end integrity posture across datasets, models, inference streams, distribution shift, and provenance."
        badge={<StatusBadge status="QUARANTINE" />}
        actions={
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            Open Trust Reports <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Datasets Audited"
          value={state.datasets.length}
          subtitle={`${quarantinedDatasets} quarantined · ${state.datasets.reduce((a, b) => a + b.totalSamples, 0).toLocaleString()} total samples`}
          icon={Database}
          tone={quarantinedDatasets > 0 ? 'quarantine' : 'accept'}
        />
        <MetricCard
          title="Models Enrolled"
          value={state.models.length}
          subtitle={`${quarantinedModels} quarantined · Tier 0–2 coverage`}
          icon={Cpu}
          tone={quarantinedModels > 0 ? 'quarantine' : 'accept'}
        />
        <MetricCard
          title="Inference Receipts"
          value={state.receipts.length}
          subtitle={`${tamperedReceipts} replay/tamper demo alert`}
          icon={FileCheck2}
          tone={tamperedReceipts > 0 ? 'review' : 'accept'}
        />
        <MetricCard
          title="Ledger Blocks"
          value={`${validBlocks}/${state.ledgerBlocks.length}`}
          subtitle="Valid append-only blocks in Demo Data"
          icon={ShieldCheck}
          tone={validBlocks === state.ledgerBlocks.length ? 'accept' : 'quarantine'}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Dataset Anomaly Breakdown (Demo Data)"
          subtitle="Flagged counts per detector family across ingested datasets"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datasetChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="name" tick={{ fill: chart.axis, fontSize: 11 }} />
                <YAxis tick={{ fill: chart.axis, fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chart.tooltipBg,
                    borderColor: chart.tooltipBorder,
                    color: chart.tooltipText,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Triggers" fill={chart.series4} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Labels" fill={chart.series3} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Duplicates" fill={chart.series2} radius={[4, 4, 0, 0]} />
                <Bar dataKey="OOD" fill={chart.series1} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Pipeline Risk Pressure by Stage (Demo Data)"
          subtitle="Higher values indicate stronger evidence requiring review or quarantine"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modulePostureData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis type="number" domain={[0, 100]} tick={{ fill: chart.axis, fontSize: 11 }} />
                <YAxis type="category" dataKey="module" tick={{ fill: chart.axis, fontSize: 12 }} width={86} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chart.tooltipBg,
                    borderColor: chart.tooltipBorder,
                    color: chart.tooltipText,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="score" name="Risk Index" fill={chart.series3} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Active Assurance Queue (Demo Data)
            </h2>
            <Link to="/security" className="text-xs font-medium text-[var(--accent-primary-text)] hover:underline">
              View Security Overview
            </Link>
          </div>
          <div className="space-y-2.5">
            {state.datasets.map((ds) => (
              <div
                key={ds.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5"
              >
                <div>
                  <Link to={`/datasets/${ds.id}`} className="text-sm font-semibold text-[var(--text-primary)] hover:underline">
                    {ds.name}
                  </Link>
                  <div className="text-xs text-[var(--text-muted)]">
                    {ds.format} · {ds.totalSamples} samples · {ds.contributors.length} contributor(s)
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <RiskIndicator score={ds.riskScore} />
                  <StatusBadge status={ds.disposition} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Latest Events</h2>
            <Link to="/activity" className="text-xs font-medium text-[var(--accent-primary-text)] hover:underline">
              All activity
            </Link>
          </div>
          <div className="space-y-3">
            {state.activities.slice(0, 4).map((act) => (
              <div key={act.id} className="border-b border-[var(--border-subtle)] pb-2.5 last:border-none last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{act.action}</span>
                  <StatusBadge status={act.disposition} />
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{act.summary}</p>
                <div className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                  {formatDateTime(act.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SecurityOverviewPage() {
  useDocumentTitle('Security Overview');
  const { state } = useDemoState();
  const chart = useThemeTokens();

  const allFindings = [
    ...state.datasetFindings.map((f) => ({
      id: f.id,
      module: 'DATA',
      asset: f.contributorId,
      severity: f.severity,
      disposition: f.disposition,
      reason: f.reason,
    })),
    ...state.modelHistory
      .filter((m) => m.disposition !== 'ACCEPT')
      .map((m) => ({
        id: m.id,
        module: 'MODEL',
        asset: m.modelName,
        severity: m.severity,
        disposition: m.disposition,
        reason: m.summary,
      })),
    ...state.shiftFindings.map((s) => ({
      id: s.id,
      module: 'SHIFT',
      asset: s.dimension,
      severity: s.severity,
      disposition: s.disposition,
      reason: s.reason,
    })),
  ];

  const severityCounts = [
    { level: 'CRITICAL', count: allFindings.filter((f) => f.severity === 'CRITICAL').length },
    { level: 'HIGH', count: allFindings.filter((f) => f.severity === 'HIGH').length },
    { level: 'MEDIUM', count: allFindings.filter((f) => f.severity === 'MEDIUM').length },
    { level: 'LOW', count: allFindings.filter((f) => f.severity === 'LOW').length },
  ];

  return (
    <div>
      <PageHeader
        title="Security Overview"
        description="Consolidated threat surface, disposition thresholds, and critical quarantine findings."
        badge={<StatusBadge status="QUARANTINE" />}
      />
      <DemoModeBanner />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          title="Critical Findings"
          value={severityCounts[0].count}
          subtitle="Immediate quarantine recommended"
          icon={ShieldAlert}
          tone="quarantine"
        />
        <MetricCard
          title="High / Medium Findings"
          value={severityCounts[1].count + severityCounts[2].count}
          subtitle="Requires analyst review or isolation"
          tone="review"
        />
        <MetricCard
          title="Quarantine Cutoff"
          value={`${Math.round(state.settings.quarantineRiskThreshold * 100)}%`}
          subtitle={`Review threshold: ${Math.round(state.settings.reviewRiskThreshold * 100)}%`}
          tone="neutral"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard title="Findings by Severity (Demo Data)" subtitle="Aggregated across Data, Model, and Shift modules">
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={severityCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="level" tick={{ fill: chart.axis, fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: chart.axis, fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chart.tooltipBg,
                    borderColor: chart.tooltipBorder,
                    color: chart.tooltipText,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Findings" fill={chart.series4} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <div className="lg:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Active Risk Findings (Demo Data)
          </h3>
          <div className="space-y-2.5">
            {allFindings.map((f) => (
              <div
                key={f.id}
                className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                      {f.module}
                    </span>
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{f.asset}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={f.severity} />
                    <StatusBadge status={f.disposition} />
                  </div>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{f.reason}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RecentActivityPage() {
  useDocumentTitle('Recent Activity');
  const { state } = useDemoState();
  const [moduleFilter, setModuleFilter] = useState('ALL');

  const filteredByModule =
    moduleFilter === 'ALL' ? state.activities : state.activities.filter((a) => a.module === moduleFilter);

  const table = useTableState<ActivityEvent>({
    items: filteredByModule,
    initialSortKey: 'timestamp',
    initialSortDir: 'desc',
    pageSize: 6,
  });

  const columns: ColumnDef<ActivityEvent>[] = [
    { key: 'time', header: 'Timestamp', sortKey: 'timestamp', render: (r) => <span className="font-mono text-xs">{formatDateTime(r.timestamp)}</span> },
    { key: 'module', header: 'Module', sortKey: 'module', render: (r) => <span className="font-mono text-xs font-semibold">{r.module}</span> },
    { key: 'action', header: 'Action', sortKey: 'action', render: (r) => <span className="font-medium text-[var(--text-primary)]">{r.action}</span> },
    { key: 'asset', header: 'Asset', render: (r) => <span className="font-mono text-xs">{r.assetRef}</span> },
    { key: 'actor', header: 'Actor', render: (r) => <span className="text-xs">{r.actor}</span> },
    { key: 'disp', header: 'Disposition', sortKey: 'disposition', render: (r) => <StatusBadge status={r.disposition} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Recent Activity"
        description="Chronological audit trail of frontend demo actions and pipeline events."
      />
      <DemoModeBanner />
      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search events, actors, or assets..." />
        <Dropdown
          label="Module"
          value={moduleFilter}
          onChange={setModuleFilter}
          options={[
            { value: 'ALL', label: 'All Modules' },
            { value: 'DATA', label: 'Data' },
            { value: 'MODEL', label: 'Model' },
            { value: 'INFERENCE', label: 'Inference' },
            { value: 'SHIFT', label: 'Shift' },
            { value: 'TRUST', label: 'Trust' },
          ]}
        />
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

      <div className="mt-6">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Timeline View (Demo Data)</h2>
        <Timeline
          entries={table.pagedItems.map((a) => ({
            id: a.id,
            title: `${a.module} · ${a.action}`,
            timestamp: formatDateTime(a.timestamp),
            status: a.disposition,
            description: `${a.summary} (Actor: ${a.actor})`,
          }))}
        />
      </div>
    </div>
  );
}
