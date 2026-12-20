import { Download, FileText, Plus, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDemoState } from '../../app/DemoStateContext';
import { useToast } from '../../app/ToastContext';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { DemoModeBanner } from '../../components/DemoModeBanner';
import { Dropdown } from '../../components/Dropdown';
import { FilterPanel } from '../../components/FilterPanel';
import { MetricCard } from '../../components/MetricCard';
import { PageHeader } from '../../components/PageHeader';
import { RiskIndicator } from '../../components/RiskIndicator';
import { SearchFilter } from '../../components/SearchFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTableState } from '../../hooks/useTableState';
import type { AuditReport } from '../../types';
import { downloadTextFile } from '../../utils/download';
import { formatDateTime } from '../../utils/format';

function buildSelfContainedDemoHtml(report: AuditReport): string {
  const rows = report.findings
    .map(
      (f) => `<tr>
        <td>${f.id}</td>
        <td>${f.module}</td>
        <td>${f.assetRef}</td>
        <td>${f.severity}</td>
        <td>${f.disposition}</td>
        <td>${f.reason}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${report.id} · VISIONTRUST Demo Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 32px; color: #0f172a; background: #f8fafc; }
  .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 24px; max-width: 920px; margin: auto; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .muted { color: #64748b; font-size: 13px; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-weight: 600; font-size: 12px; background: #f1f5f9; border: 1px solid #cbd5e1; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
  th { background: #f1f5f9; }
</style>
</head>
<body>
  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div>
        <h1>VISIONTRUST — Evidence Over Blind Trust.</h1>
        <div class="muted">${report.title} · Generated ${report.createdAtUtc} (DEMO DATA)</div>
      </div>
      <span class="badge">${report.overallDisposition}</span>
    </div>
    <p class="muted" style="margin-top:14px;">Dataset: <strong>${report.datasetName}</strong> · Model: <strong>${report.modelName}</strong> · Risk Score: ${Math.round(report.riskScore * 100)}%</p>
    <table>
      <thead><tr><th>ID</th><th>Module</th><th>Asset</th><th>Severity</th><th>Disposition</th><th>Reason</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="muted" style="margin-top:18px;">Notice: This export contains frontend Demo Data preview values only.</p>
  </div>
</body>
</html>`;
}

export function ReportsDashboardPage() {
  useDocumentTitle('Reports Dashboard');
  const { state, generateReportDemo } = useDemoState();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [datasetId, setDatasetId] = useState(state.datasets[0]?.id || '');
  const [modelId, setModelId] = useState(state.models[0]?.id || '');
  const [dispFilter, setDispFilter] = useState('ALL');

  const items = dispFilter === 'ALL' ? state.reports : state.reports.filter((r) => r.overallDisposition === dispFilter);
  const table = useTableState<AuditReport>({ items, initialSortKey: 'createdAtUtc', pageSize: 6 });

  const handleGenerate = () => {
    const rpt = generateReportDemo(datasetId, modelId);
    pushToast('Demo Report Created', `${rpt.id} generated in Demo Data store.`, 'success');
    navigate(`/reports/${rpt.id}`);
  };

  const columns: ColumnDef<AuditReport>[] = [
    {
      key: 'title',
      header: 'Report',
      sortKey: 'title',
      render: (r) => (
        <div>
          <Link to={`/reports/${r.id}`} className="font-semibold text-[var(--text-primary)] hover:underline">
            {r.title}
          </Link>
          <div className="font-mono text-[11px] text-[var(--text-muted)]">{r.id}</div>
        </div>
      ),
    },
    { key: 'ds', header: 'Dataset', render: (r) => <span className="text-xs">{r.datasetName}</span> },
    { key: 'mdl', header: 'Model', render: (r) => <span className="text-xs">{r.modelName}</span> },
    { key: 'risk', header: 'Risk', sortKey: 'riskScore', render: (r) => <RiskIndicator score={r.riskScore} /> },
    { key: 'disp', header: 'Disposition', sortKey: 'overallDisposition', render: (r) => <StatusBadge status={r.overallDisposition} /> },
    { key: 'created', header: 'Generated', sortKey: 'createdAtUtc', render: (r) => <span className="text-xs">{formatDateTime(r.createdAtUtc)}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Reports Dashboard"
        description="Generate, inspect, and export self-contained assurance reports and linked Trust Passports."
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="report" />

      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-sm)]">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Dataset
          <select
            value={datasetId}
            onChange={(e) => setDatasetId(e.target.value)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            {state.datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Model
          <select
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            className="mt-1 block rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          >
            {state.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={handleGenerate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" /> Generate Demo Report
        </button>
      </div>

      <FilterPanel>
        <SearchFilter value={table.search} onChange={table.setSearch} placeholder="Search reports by title, dataset, or model..." />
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
        rowKey={(r) => r.id}
        sortKey={table.sortKey}
        sortDir={table.sortDir}
        onSort={table.toggleSort}
        page={table.page}
        totalPages={table.totalPages}
        totalItems={table.totalItems}
        onPageChange={table.setPage}
        onRowClick={(r) => navigate(`/reports/${r.id}`)}
      />
    </div>
  );
}

export function ReportDetailsPage() {
  useDocumentTitle('Report Details');
  const { reportId } = useParams();
  const { state } = useDemoState();
  const { pushToast } = useToast();
  const report = state.reports.find((r) => r.id === reportId) || state.reports[0];

  const handleDownloadJson = () => {
    downloadTextFile(`${report.id}-demo.json`, JSON.stringify(report, null, 2), 'application/json');
    pushToast('JSON Downloaded (Demo)', `Saved ${report.id}-demo.json`, 'success');
  };

  const handleDownloadHtml = () => {
    downloadTextFile(`${report.id}-demo.html`, buildSelfContainedDemoHtml(report), 'text/html');
    pushToast('HTML Report Downloaded (Demo)', `Saved self-contained ${report.id}-demo.html`, 'success');
  };

  return (
    <div>
      <PageHeader
        title={report.title}
        description={`Report ${report.id} · ${formatDateTime(report.createdAtUtc)}`}
        badge={<StatusBadge status={report.overallDisposition} />}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON (Demo)
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]"
            >
              <FileText className="h-3.5 w-3.5" /> Export HTML (Demo)
            </button>
          </div>
        }
      />
      <DemoModeBanner />
      <WorkflowStepper activeStage="report" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard title="Dataset" value={report.datasetName} />
        <MetricCard title="Model" value={report.modelName} />
        <MetricCard
          title="Findings Total"
          value={report.findingsSummary.total}
          subtitle={`${report.findingsSummary.critical} critical · ${report.findingsSummary.high} high`}
          tone={report.findingsSummary.critical > 0 ? 'quarantine' : 'accept'}
        />
      </div>

      <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Findings Summary (Demo Data)</h2>
        <div className="space-y-2.5 text-xs">
          {report.findings.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface-subtle)] p-3">
              <div>
                <span className="font-mono font-semibold text-[var(--text-primary)]">{f.module}</span>{' '}
                <span className="text-[var(--text-muted)]">({f.assetRef})</span>
                <p className="mt-0.5 text-[var(--text-secondary)]">{f.reason}</p>
              </div>
              <div className="flex gap-2">
                <StatusBadge status={f.severity} />
                <StatusBadge status={f.disposition} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
