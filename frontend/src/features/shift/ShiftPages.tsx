import { Activity, Play, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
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
import { useToast } from '../../app/ToastContext';
import { ChartCard } from '../../components/ChartCard';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dropdown } from '../../components/Dropdown';
import { FilterPanel } from '../../components/FilterPanel';
import { HashDisplay } from '../../components/HashDisplay';
import { MetricCard } from '../../components/MetricCard';
import { PageHeader } from '../../components/PageHeader';
import { SearchFilter } from '../../components/SearchFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { Tabs } from '../../components/Tabs';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTableState } from '../../hooks/useTableState';
import { useThemeTokens } from '../../hooks/useThemeTokens';
import type { ReferenceProfile, ShiftFinding } from '../../types';
import { formatDateTime } from '../../utils/format';

export function ShiftDashboardPage() {
  useDocumentTitle('Shift Dashboard');
  const { state } = useDemoState();
  const chart = useThemeTokens();
  const latest = state.shiftComparisons[0];

  const dimChart = latest.dimensions.map((d) => ({
    dimension: d.dimension.replace(' Embedding', ''),
    PSI: d.psi,
    KS: d.ksStatistic,
    Wasserstein: d.wassersteinDistance,
  }));

  return (
    <div>
      <PageHeader
        title="Distribution Shift Dashboard"
        description="Separate benign environmental drift from localized or unexplained data manipulation."
        badge={<StatusBadge status={latest.classification} />}
        actions={
          <Link
            to="/shift/compare"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Activity className="h-3.5 w-3.5" /> Run Comparison
          </Link>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="shift" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard title="Reference Profiles" value={state.referenceProfiles.length} subtitle="Baseline feature & physical stats" />
        <MetricCard title="Latest Shift Score" value={`${Math.round(latest.totalShiftScore * 100)}%`} subtitle={latest.targetDatasetName} tone={latest.disposition === 'QUARANTINE' ? 'quarantine' : 'review'} />
        <MetricCard title="MMD Permutation p" value={latest.mmdPValue.toFixed(3)} subtitle={`MMD stat: ${latest.mmdStatistic.toFixed(3)}`} />
        <MetricCard title="Unexplained Share" value={`${latest.unexplainedSharePct}%`} subtitle="Residual after physical attribution" tone={latest.unexplainedSharePct > 25 ? 'quarantine' : 'accept'} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Shift Metrics by Dimension (Demo Data)" subtitle={`Latest comparison: ${latest.targetDatasetName}`}>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dimChart}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="dimension" tick={{ fill: chart.axis, fontSize: 11 }} />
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
                <Bar dataKey="KS" fill={chart.series2} radius={[4, 4, 0, 0]} />
                <Bar dataKey="PSI" fill={chart.series3} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Wasserstein" fill={chart.series1} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Recent Shift Evaluations</h3>
          <div className="space-y-3">
            {state.shiftComparisons.map((cmp) => (
              <div key={cmp.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{cmp.targetDatasetName}</span>
                  <StatusBadge status={cmp.classification} />
                </div>
                <div className="mt-1 text-[var(--text-secondary)]">
                  Baseline: {cmp.referenceProfileName} · Unexplained: <strong>{cmp.unexplainedSharePct}%</strong> · Energy-OOD median: <code className="font-mono">{cmp.energyOodMedian}</code>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReferenceProfilesPage() {
  useDocumentTitle('Reference Profiles');
  const { state, createReferenceProfileDemo } = useDemoState();
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [datasetId, setDatasetId] = useState(state.datasets[1]?.id || state.datasets[0]?.id || '');

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      pushToast('Profile Name Required', 'Provide a name for the new reference profile.', 'warning');
      return;
    }
    const created = createReferenceProfileDemo(name.trim(), datasetId);
    setName('');
    pushToast('Demo Profile Created', `${created.name} added to Demo Data.`, 'success');
  };

  const columns: ColumnDef<ReferenceProfile>[] = [
    { key: 'name', header: 'Profile Name', render: (p) => <span className="font-semibold text-[var(--text-primary)]">{p.name}</span> },
    { key: 'samples', header: 'Samples', render: (p) => p.sampleCount },
    { key: 'bright', header: 'Mean Brightness', render: (p) => <span className="font-mono text-xs">{p.meanBrightness.toFixed(2)}</span> },
    { key: 'sharp', header: 'Mean Sharpness', render: (p) => <span className="font-mono text-xs">{p.meanSharpness.toFixed(3)}</span> },
    { key: 'hash', header: 'Profile Hash', render: (p) => <HashDisplay value={p.profileHash} /> },
    { key: 'created', header: 'Created', render: (p) => <span className="text-xs">{formatDateTime(p.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Reference Profiles" description="Baseline photometric and embedding distributions used to detect operational drift." />
      <DemoModeBanner />
      <WorkflowStepper activeStage="shift" />

      <form
        onSubmit={handleCreate}
        className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]"
      >
        <label className="flex-1 min-w-[200px] text-xs font-medium text-[var(--text-secondary)]">
          New Profile Name
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Daytime Highway Reference"
            className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Source Dataset
          <select
            value={datasetId}
            onChange={(e) => setDatasetId(e.target.value)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            {state.datasets.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" /> Build Demo Profile
        </button>
      </form>

      <DataTable columns={columns} rows={state.referenceProfiles} rowKey={(p) => p.id} />
    </div>
  );
}

export function DistributionComparisonPage() {
  useDocumentTitle('Distribution Comparison');
  const { state, runShiftComparisonDemo } = useDemoState();
  const { pushToast } = useToast();
  const chart = useThemeTokens();

  const [selectedComparisonId, setSelectedComparisonId] = useState(state.shiftComparisons[0]?.id || '');
  const [profileId, setProfileId] = useState(state.referenceProfiles[0]?.id || '');
  const [targetName, setTargetName] = useState('Night-Fog-Batch-12');
  const [scenario, setScenario] = useState<'drift' | 'suspicious'>('drift');
  const [activeHistTab, setActiveHistTab] = useState<'Brightness' | 'Contrast' | 'Sharpness'>('Brightness');

  const cmp = state.shiftComparisons.find((c) => c.id === selectedComparisonId) || state.shiftComparisons[0];
  const histData = cmp.histograms[activeHistTab];

  const handleCompare = () => {
    const created = runShiftComparisonDemo(profileId, targetName.trim() || 'Target-Batch', scenario);
    setSelectedComparisonId(created.id);
    pushToast('Comparison Generated (Demo)', `${created.targetDatasetName}: ${created.classification}`, 'info');
  };

  return (
    <div>
      <PageHeader
        title="Distribution Comparison"
        description="Compare reference vs operational batches across KS (BH-adjusted), PSI, Wasserstein, MMD, and Energy-OOD."
        badge={<StatusBadge status={cmp.classification} />}
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="shift" />

      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Inspect Existing Comparison
          <select
            value={cmp.id}
            onChange={(e) => setSelectedComparisonId(e.target.value)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            {state.shiftComparisons.map((c) => (
              <option key={c.id} value={c.id}>
                {c.targetDatasetName} ({c.classification})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Reference Profile
          <select
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            {state.referenceProfiles.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          New Target Batch
          <input
            type="text"
            value={targetName}
            onChange={(e) => setTargetName(e.target.value)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Demo Scenario
          <select
            value={scenario}
            onChange={(e) => setScenario(e.target.value as 'drift' | 'suspicious')}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            <option value="drift">Benign Illumination Drift</option>
            <option value="suspicious">Suspicious Localized Manipulation</option>
          </select>
        </label>
        <button
          type="button"
          onClick={handleCompare}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <Play className="h-3.5 w-3.5" /> Run Comparison (Demo)
        </button>
      </div>

      <ChartCard
        title={`Density Overlay · ${activeHistTab} (Demo Data)`}
        subtitle={`${cmp.referenceProfileName} vs ${cmp.targetDatasetName}`}
      >
        <Tabs
          tabs={[
            { id: 'Brightness', label: 'Brightness' },
            { id: 'Contrast', label: 'Contrast' },
            { id: 'Sharpness', label: 'Sharpness' },
          ]}
          activeId={activeHistTab}
          onChange={(id) => setActiveHistTab(id as 'Brightness' | 'Contrast' | 'Sharpness')}
        />
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={histData}>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
              <XAxis dataKey="bin" tick={{ fill: chart.axis, fontSize: 11 }} />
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
              <Area type="monotone" dataKey="referenceDensity" name="Reference" stroke={chart.series1} fill={chart.series1} fillOpacity={0.18} />
              <Area type="monotone" dataKey="targetDensity" name="Target" stroke={chart.series3} fill={chart.series3} fillOpacity={0.22} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
        <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Statistical & Attribution Table (Demo Data)</h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] uppercase text-[var(--text-muted)]">
                <th className="py-2 pr-4">Dimension</th>
                <th className="py-2 pr-4">KS Stat</th>
                <th className="py-2 pr-4">Adj. p-Value</th>
                <th className="py-2 pr-4">PSI</th>
                <th className="py-2 pr-4">Wasserstein</th>
                <th className="py-2 pr-4">Attribution Share</th>
                <th className="py-2">Significant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
              {cmp.dimensions.map((d) => (
                <tr key={d.dimension}>
                  <td className="py-2.5 pr-4 font-sans font-semibold text-[var(--text-primary)]">{d.dimension}</td>
                  <td className="py-2.5 pr-4">{d.ksStatistic.toFixed(2)}</td>
                  <td className="py-2.5 pr-4">{d.ksPValueAdjusted.toFixed(3)}</td>
                  <td className="py-2.5 pr-4">{d.psi.toFixed(2)}</td>
                  <td className="py-2.5 pr-4">{d.wassersteinDistance.toFixed(2)}</td>
                  <td className="py-2.5 pr-4">{d.attributionSharePct}%</td>
                  <td className="py-2.5 font-sans"><StatusBadge status={d.significant ? 'REVIEW' : 'ACCEPT'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ShiftFindingsPage() {
  useDocumentTitle('Shift Findings');
  const { state } = useDemoState();
  const [sevFilter, setSevFilter] = useState('ALL');
  const items = sevFilter === 'ALL' ? state.shiftFindings : state.shiftFindings.filter((f) => f.severity === sevFilter);
  const table = useTableState<ShiftFinding>({ items, initialSortKey: 'createdAt', pageSize: 8 });

  const columns: ColumnDef<ShiftFinding>[] = [
    { key: 'dim', header: 'Dimension', sortKey: 'dimension', render: (f) => <span className="font-semibold text-[var(--text-primary)]">{f.dimension}</span> },
    { key: 'reason', header: 'Reason', render: (f) => <span className="text-xs">{f.reason}</span> },
    { key: 'ev', header: 'Evidence', render: (f) => <span className="font-mono text-xs">{f.evidence}</span> },
    { key: 'sev', header: 'Severity', sortKey: 'severity', render: (f) => <StatusBadge status={f.severity} /> },
    { key: 'disp', header: 'Disposition', sortKey: 'disposition', render: (f) => <StatusBadge status={f.disposition} /> },
  ];

  return (
    <div>
      <PageHeader title="Shift Findings" description="Flagged operational drift and unexplained distribution shift findings." />
      <DemoModeBanner />
      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search shift findings..." />
        <Dropdown
          label="Severity"
          value={sevFilter}
          onChange={setSevFilter}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'CRITICAL', label: 'Critical' },
            { value: 'MEDIUM', label: 'Medium' },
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
      />
    </div>
  );
}
