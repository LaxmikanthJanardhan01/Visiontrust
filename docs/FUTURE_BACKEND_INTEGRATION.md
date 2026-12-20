# Future Backend Integration Guide

VISIONTRUST's frontend is architected so the future FastAPI backend (specified in [API_ARCHITECTURE.md](file:///c:/trust%20wrothy/docs/API_ARCHITECTURE.md)) can replace the client-side **Demo Data** adapter without rewriting UI components.

---

## 1. Centralized API Transport (`src/services/api/client.ts`)
- **Environment Variable:** `VITE_API_BASE_URL` (defaults to `""` same-origin `/api/v1` when served by FastAPI/Nginx).
- **Data Mode Switch:** `VITE_USE_DEMO_DATA` (`"true"` by default in this frontend-only phase, also inspectable in Administration -> Settings).
- **Strict Honesty Rule:** When live backend mode is enabled in the future, API failures MUST surface `ErrorState` / toast errors rather than silently falling back to demo fixtures.

---

## 2. Frontend Service -> Backend Endpoint Mapping

| Frontend Service Module | Target Backend Endpoints (`/api/v1/...`) | Notes |
| :--- | :--- | :--- |
| `dashboardApi.ts` | `GET /health`, `GET /datasets`, `GET /models`, `GET /ledger/blocks` | Replaces computed demo summaries with live SQLite queries. |
| `datasetsApi.ts` | `POST /datasets/ingest`, `POST /datasets/{id}/audit`, `GET /datasets/{id}/findings` | Multipart ZIP upload with backend Zip-Slip & size validation. |
| `modelsApi.ts` | `POST /models/enroll`, `POST /models/{id}/audit`, `GET /models` | Enforces Tier 0/1/2 `AccessDenied -> UNAVAILABLE` semantics. |
| `inferenceApi.ts` | `POST /inference/run`, `POST /provenance/verify`, `POST /provenance/verify-batch` | Real Ed25519 signature + pinned root key + SQLite `receipt_nonces` replay check. |
| `shiftApi.ts` | `POST /shift/profiles`, `POST /shift/analyze` | Real MMD, BH-KS, PSI, Wasserstein & physical attribution. |
| `provenanceApi.ts` | `POST /custody/chains/{id}/hops`, `GET /blast-radius/{nodeId}`, `GET /ledger/blocks`, `POST /ledger/verify`, `POST /ledger/checkpoints` | Real SQLite append-only ledger & Merkle inclusion proofs. |
| `reportsApi.ts` | `GET /reports/{runId}/passport`, `POST /reports/passport/verify`, `GET /reports/{runId}/html` | Server-signed Trust Passport & self-contained HTML reports. |
| `adminApi.ts` | `GET/POST /actors`, `GET/POST /users`, `GET/POST /api-keys`, `POST /auth/login` | RBAC Bearer auth & key lifecycle management. |

---

## 3. Verification Semantics Reminder
In this frontend-only phase, any "Verify", "Run Audit", or "Generate Report" action updates local in-memory demo state and labels outputs as **Demo Data (Simulated Frontend Preview)** until wired to real backend endpoints.
