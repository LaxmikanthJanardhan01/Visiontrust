# VISIONTRUST Frontend Architecture

**Brand:** VISIONTRUST — *Evidence Over Blind Trust.*

---

## 1. Architectural Goals
1. **Offline-First Self-Contained Bundle:** Zero external CDN fonts, icons, or third-party analytics. Everything compiles into `frontend/dist` via Vite.
2. **Strict Separation of UI, State, Demo Data & Future Backend API:**
   - Components never contain hardcoded API URLs or inline fetch logic.
   - All data operations pass through `src/services/api/` interfaces, currently backed by a stateful client-side Demo Data adapter (`src/data/`) with explicit **Demo Data** indicators.
3. **Workflow-Centric Navigation:** Supports the non-linear lifecycle journey:
   `DATA -> MODEL -> INFERENCE -> DISTRIBUTION SHIFT -> PROVENANCE -> TRUST REPORT`
   while allowing auditors to inspect any existing record directly via the sidebar or cross-entity deep links.
4. **State-Preserving Dual Theme System:** `ThemeContext` manages `light | dark | system` via CSS custom properties on `:root` (`data-theme="light" | "dark"`), ensuring switching themes never unmounts routes, clears filters, or resets forms.

---

## 2. Folder Structure

```text
frontend/
  index.html
  package.json
  tsconfig.json
  vite.config.ts
  src/
    app/
      App.tsx                 # Providers + RouterProvider / BrowserRouter
      routes.tsx              # All 38 route definitions + metadata
      ThemeContext.tsx        # Light / Dark / System theme state & persistence
      DemoStateContext.tsx    # Interactive in-memory demo store (datasets, models, etc.)
      ToastContext.tsx        # Global toast notification queue
    styles/
      tokens.css              # Semantic light & dark CSS variables
      global.css              # Tailwind v4 import, typography, scrollbar, print rules
    types/
      common.ts               # Disposition, Severity, AccessTier, PaginatedResult, WorkflowStep
      dataset.ts              # Dataset, Sample, DatasetFinding, UploadPreview
      model.ts                # RegisteredModel, ModelFingerprint, ModelVerification, ModelAuditRun
      inference.ts            # InferenceRecord, InferenceReceipt, ReceiptVerificationResult
      shift.ts                # ReferenceProfile, ShiftComparison, ShiftFinding
      provenance.ts           # CustodyHop, LineageGraph, LedgerBlock, MerkleCheckpoint, TrustPassport
      report.ts               # AuditReport
      admin.ts                # Actor, UserAccount, ApiKeyRecord, WorkspaceSettings
    data/
      sampleImages.ts         # Deterministic offline SVG/data-URI visual samples
      demoStore.ts            # Initial seeded demo records across all modules
    services/
      api/
        client.ts             # Base HTTP client + VITE_API_BASE_URL + mode switch (demo vs live)
        dashboardApi.ts
        datasetsApi.ts
        modelsApi.ts
        inferenceApi.ts
        shiftApi.ts
        provenanceApi.ts
        reportsApi.ts
        adminApi.ts
    hooks/
      useTableState.ts        # Search, filter, sort, pagination hook
      useThemeTokens.ts       # Resolved chart/SVG palette tokens for Recharts
      useDocumentTitle.ts     # Sets "<Page> · VISIONTRUST"
    utils/
      format.ts               # Date, bytes, percentage, hash truncation
      download.ts             # Real client-side JSON / HTML demo report export
    components/
      AppSidebar.tsx
      Topbar.tsx
      ThemeToggle.tsx
      WorkflowStepper.tsx
      DemoModeBanner.tsx
      PageHeader.tsx
      MetricCard.tsx
      StatusBadge.tsx
      RiskIndicator.tsx
      DataTable.tsx
      SearchFilter.tsx
      FilterPanel.tsx
      ChartCard.tsx
      Timeline.tsx
      HashDisplay.tsx
      FileUploader.tsx
      ImagePreview.tsx
      Dialog.tsx
      ConfirmDialog.tsx
      Dropdown.tsx
      Tabs.tsx
      EmptyState.tsx
      LoadingState.tsx
      ErrorState.tsx
      Pagination.tsx
      Toast.tsx
    layouts/
      MainLayout.tsx
      AuthLayout.tsx
    features/
      dashboard/
      datasets/
      models/
      inference/
      shift/
      provenance/
      ledger/
      reports/
      administration/
    pages/                    # Clean route entry components mapping to the 38 routes
```

---

## 3. Complete 38-Route Map

| Group | # | Page | Route |
| :--- |---:| :--- | :--- |
| **Dashboard** | 1 | Dashboard Overview | `/` |
| | 2 | Security Overview | `/security` |
| | 3 | Recent Activity | `/activity` |
| **Dataset Assurance** | 4 | Dataset Management | `/datasets` |
| | 5 | Dataset Upload | `/datasets/upload` |
| | 6 | Dataset Details | `/datasets/:datasetId` |
| | 7 | Dataset Audit | `/datasets/:datasetId/audit` |
| | 8 | Dataset Findings | `/datasets/findings` |
| | 9 | Sample Explorer | `/datasets/samples` |
| **Model Assurance** | 10 | Model Registry | `/models` |
| | 11 | Model Registration | `/models/register` |
| | 12 | Model Details | `/models/:modelId` |
| | 13 | Model Verification | `/models/:modelId/verify` |
| | 14 | Model Audit History | `/models/history` |
| **Inference Assurance** | 15 | Inference Console | `/inference` |
| | 16 | Inference History | `/inference/history` |
| | 17 | Inference Receipts | `/inference/receipts` |
| | 18 | Receipt Details | `/inference/receipts/:receiptId` |
| | 19 | Receipt Verification | `/inference/verify` |
| **Distribution Shift** | 20 | Shift Dashboard | `/shift` |
| | 21 | Reference Profiles | `/shift/profiles` |
| | 22 | Distribution Comparison | `/shift/compare` |
| | 23 | Shift Findings | `/shift/findings` |
| **Provenance & Integrity** | 24 | Custody History | `/provenance/custody` |
| | 25 | Dataset Lineage | `/provenance/datasets` |
| | 26 | Model Lineage | `/provenance/models` |
| | 27 | Provenance Verification | `/provenance/verify` |
| | 28 | Ledger Explorer | `/ledger` |
| | 29 | Ledger Block Details | `/ledger/blocks/:blockIndex` |
| | 30 | Merkle Checkpoints | `/ledger/checkpoints` |
| | 31 | Trust Passport | `/trust-passport` |
| **Reports** | 32 | Reports Dashboard | `/reports` |
| | 33 | Report Details | `/reports/:reportId` |
| **Administration** | 34 | Actor Management | `/admin/actors` |
| | 35 | User Management | `/admin/users` |
| | 36 | API Key Management UI | `/admin/api-keys` |
| | 37 | Settings | `/admin/settings` |
| | 38 | Login | `/login` |
