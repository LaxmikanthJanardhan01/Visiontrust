# VISIONTRUST Frontend Implementation Plan

**Brand:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Scope:** Frontend-only React + TypeScript + Vite application (`frontend/`) backed by a typed centralized demo-data and API abstraction layer. No backend server, database, or real cryptographic/ML execution is implemented in this phase.

---

## Workspace Inspection Summary
- **Existing Code:** No frontend application currently exists in `c:\trust wrothy` (only `docs/` research files, `references/` audited repositories, and `.agents/`).
- **Available Tooling:** Node `v26.14.0`, `npm.cmd` `11.21.3`, `npx.cmd` (`pnpm` is not installed; PowerShell `npm.ps1` execution policy requires `npm.cmd`).
- **Missing:** `frontend/` project scaffold, `package.json`, `tsconfig.json`, Tailwind v4 styling system, React Router setup, all 38 pages, reusable UI kit, and demo-data/API service layer.

---

## Phased Delivery Plan

### Phase 1 — Planning & Design System Documentation (Current Gate)
- **P1.1:** Inspect workspace and evaluate UI reference compatibility/licenses.
- **P1.2:** Document `FRONTEND_IMPLEMENTATION_PLAN.md`, `FRONTEND_FEATURE_STATUS.md`, `FRONTEND_ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `UI_REFERENCE_DECISIONS.md`, and `FUTURE_BACKEND_INTEGRATION.md`.

### Phase 2 — Project Scaffolding & Dual Theme Foundation
- **P2.1:** Initialize `frontend/` (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, Tailwind CSS v4).
- **P2.2:** Implement semantic CSS design tokens (`src/styles/tokens.css`) for Light Mode (default), Dark Mode (deep neutral surfaces), and System preference (`prefers-color-scheme`) with `localStorage` persistence.
- **P2.3:** Build `ThemeProvider` + `ThemeToggle` (Light / Dark / System) ensuring theme switches never reset React state, filters, or form inputs.
- **P2.4:** Build `AppContext` / `ToastProvider` and strict **Demo Data** banner/disclaimer primitives.

### Phase 3 — Domain Types, Demo Data & API Service Layer
- **P3.1:** Define comprehensive TypeScript interfaces (`src/types/`) for Datasets, Samples, Findings, Models, Inference Records, Receipts, Distribution Shift Profiles, Custody Hops, Lineage DAG, Ledger Blocks, Merkle Checkpoints, Trust Passports, Reports, Actors, Users, and API Keys.
- **P3.2:** Create deterministic, realistic, clearly labeled **Demo Data** (`src/data/`) plus clean SVG/canvas sample image previews generated locally offline.
- **P3.3:** Implement centralized API client (`src/services/api/`) with typed endpoints and demo-mode adapter (zero hardcoded URLs in components).

### Phase 4 — Reusable Component Library & App Shell
- **P4.1:** Build core layout shell: `AppSidebar` (collapsible + mobile drawer), `Topbar` (workflow stepper, theme toggle, demo-mode indicator, user/auth menu), `PageHeader`, `MainLayout`.
- **P4.2:** Build all reusable components: `MetricCard`, `StatusBadge`, `RiskIndicator`, `DataTable` (sorting, search, pagination, empty/loading/error states), `SearchFilter`, `FilterPanel`, `ChartCard` (theme-aware Recharts wrapper), `Timeline`, `HashDisplay` (copy-to-clipboard), `FileUploader` (drag/drop + client SHA-256 preview), `ImagePreview`, `Dialog`, `ConfirmDialog`, `Dropdown`, `Tabs`, `EmptyState`, `LoadingState`, `ErrorState`, `Pagination`, `Toast`.

### Phase 5 — Workflow & Feature Pages (All 38 Routes)
- **P5.1 Dashboard (3 routes):** Dashboard Overview, Security Overview, Recent Activity.
- **P5.2 Dataset Assurance (6 routes):** Dataset Management, Dataset Upload, Dataset Details, Dataset Audit, Dataset Findings, Sample Explorer.
- **P5.3 Model Assurance (5 routes):** Model Registry, Model Registration, Model Details, Model Verification, Model Audit History.
- **P5.4 Inference Assurance (5 routes):** Inference Console, Inference History, Inference Receipts, Receipt Details, Receipt Verification.
- **P5.5 Distribution Shift (4 routes):** Shift Dashboard, Reference Profiles, Distribution Comparison, Shift Findings.
- **P5.6 Provenance & Integrity (8 routes):** Custody History, Dataset Lineage, Model Lineage, Provenance Verification, Ledger Explorer, Ledger Block Details, Merkle Checkpoints, Trust Passport.
- **P5.7 Reports (2 routes):** Reports Dashboard, Report Details (with real client-side JSON/HTML demo export).
- **P5.8 Administration (5 routes):** Actor Management, User Management, API Key Management UI, Settings, Login.

### Phase 6 — Verification, Testing & Handover
- **P6.1:** Run `tsc --noEmit` and `npm.cmd run build` (fix every TypeScript/Vite error).
- **P6.2:** Verify all 38 routes in a real headless/DevTools browser across Desktop, Tablet, and Mobile viewports in Light, Dark, and System modes, checking console errors, theme persistence across reload, interactive filters/dialogs/forms/charts, and strict branding compliance.
- **P6.3:** Update `docs/FRONTEND_FEATURE_STATUS.md` and `README_FRONTEND.md` with observed results and stop for review.
