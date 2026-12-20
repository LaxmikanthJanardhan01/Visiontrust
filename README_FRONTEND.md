# VISIONTRUST Frontend

**Tagline:** Evidence Over Blind Trust.

> [!NOTE]
> **Frontend-Only / Demo Data Notice:** This application is the frontend workspace for VISIONTRUST. All cryptographic signatures, hash chains, dataset scans, model checks, distribution statistics, and audit reports run in a local **Demo Data** state simulator for interface evaluation and do **not** execute real cryptographic verification, machine learning inference, or backend database persistence.

---

## 1. Overview

VISIONTRUST is an offline-first Computer Vision AI integrity assurance platform built around a continuous six-stage assurance workflow:

`DATA -> MODEL -> INFERENCE -> DISTRIBUTION SHIFT -> PROVENANCE -> TRUST REPORT`

The frontend provides 38 routes across eight functional areas, complete Light / Dark / System theming, interactive demo workflows, and a typed service layer ready for future backend API integration.

## 2. Technology Stack

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| Framework | React + TypeScript | `19.1.0` / `5.8.3` | Component UI and strict static typing |
| Build Tool | Vite | `6.4.6` | Local dev server and production bundler |
| Styling | Tailwind CSS + CSS Custom Properties | `4.1.7` (`@tailwindcss/vite`) | Semantic Light & Dark theme tokens and responsive layout |
| Routing | React Router DOM | `7.6.0` | Client-side routing across all 38 pages |
| Icons | Lucide React | `0.511.0` | Consistent iconography |
| Charts | Recharts | `2.15.3` | Theme-aware charts for drift, receipts, findings, and risk |

## 3. Dual Theme System

- **Light Mode (Default):** Clean neutral light surfaces (`--bg-canvas`, `--bg-surface`), crisp borders, dark ink text, and restrained emerald primary accents.
- **Dark Mode:** Deep neutral charcoal surfaces (`data-theme="dark"`) designed with accessible contrast, subtle borders, and semantic status tones.
- **System Mode:** Automatically tracks `prefers-color-scheme` and updates dynamically when OS preference changes.
- **Persistence & State Safety:** Theme preference is persisted in `localStorage` under `visiontrust.theme`. Switching themes updates CSS custom properties and Recharts colors live without resetting search inputs, table filters, pagination, or active tabs.

## 4. Implemented Functional Modules & Routes (38 Routes)

1. **Dashboard**
   - `/` — Dashboard Overview
   - `/security` — Security Overview
   - `/activity` — Recent Activity
2. **Dataset Assurance**
   - `/datasets` — Dataset Management
   - `/datasets/upload` — Dataset Upload (client-side file selection & validation)
   - `/datasets/:datasetId` — Dataset Details
   - `/datasets/:datasetId/audit` — Dataset Audit
   - `/datasets/findings` — Dataset Findings
   - `/datasets/samples` — Sample Explorer (filterable sample gallery + preview)
3. **Model Assurance**
   - `/models` — Model Registry
   - `/models/register` — Model Registration
   - `/models/:modelId` — Model Details
   - `/models/:modelId/verify` — Model Verification (interactive simulated check)
   - `/models/history` — Model Audit History
4. **Inference Assurance**
   - `/inference` — Inference Console (simulated receipt creation)
   - `/inference/history` — Inference History
   - `/inference/receipts` — Inference Receipts
   - `/inference/receipts/:receiptId` — Receipt Details
   - `/inference/verify` — Receipt Verification (explicitly unverified until user triggers simulation)
5. **Distribution Shift**
   - `/shift` — Shift Dashboard
   - `/shift/profiles` — Reference Profiles
   - `/shift/compare` — Distribution Comparison
   - `/shift/findings` — Shift Findings
6. **Provenance & Integrity**
   - `/provenance/custody` — Custody History
   - `/provenance/datasets` — Dataset Lineage
   - `/provenance/models` — Model Lineage
   - `/provenance/verify` — Provenance Verification
   - `/ledger` — Ledger Explorer (includes simulated tamper & restore check)
   - `/ledger/blocks/:blockIndex` — Ledger Block Details
   - `/ledger/checkpoints` — Merkle Checkpoints
   - `/trust-passport` — Trust Passport
7. **Reports**
   - `/reports` — Reports Dashboard (includes Demo JSON & HTML report export)
   - `/reports/:reportId` — Report Details
8. **Administration**
   - `/admin/actors` — Actor Management
   - `/admin/users` — User Management
   - `/admin/api-keys` — API Key Management UI
   - `/admin/settings` — Settings
   - `/login` — Login

## 5. Folder Structure

```text
frontend/
  index.html
  package.json
  tsconfig.json
  tsconfig.app.json
  tsconfig.node.json
  vite.config.ts
  src/
    app/              # Providers (Theme, Toast, DemoState) & Route definitions
    components/       # Reusable UI primitives (26 components)
    data/             # Centralized Demo Data state & inline SVG sample previews
    features/         # Feature page modules mapped to the 8 domains
    hooks/            # Shared React hooks (theme tokens, document title, table state)
    layouts/          # MainLayout (sidebar + topbar + stepper) & AuthLayout
    services/api/     # Typed API client abstraction for future backend integration
    styles/           # Semantic Light/Dark CSS tokens & global rules
    types/            # Domain TypeScript interfaces
    utils/            # Formatting and client-side demo file export helpers
```

## 6. Local Development Commands

Run from the workspace root (Windows PowerShell — use `npm.cmd` / `npx.cmd` if `.ps1` script execution is restricted):

```powershell
# Install dependencies
Push-Location frontend
npm.cmd install

# Start development server
npm.cmd run dev

# Run TypeScript type check
npx.cmd tsc -b

# Build for production
npm.cmd run build

# Preview production bundle locally
npm.cmd run preview
Pop-Location
```

## 7. Related Documentation

- [Frontend Implementation Plan](docs/FRONTEND_IMPLEMENTATION_PLAN.md)
- [Frontend Feature Status](docs/FRONTEND_FEATURE_STATUS.md)
- [Frontend Architecture](docs/FRONTEND_ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [UI Reference Decisions](docs/UI_REFERENCE_DECISIONS.md)
- [Future Backend Integration](docs/FUTURE_BACKEND_INTEGRATION.md)
