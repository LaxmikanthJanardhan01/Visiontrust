# VISIONTRUST Backend Implementation Plan

**Project:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Scope:** Structured Phases 2–11 following Phase 0 Audit & Phase 1 Architecture Sign-off.

> [!IMPORTANT]
> Implementation begins **only** after explicit user approval of Phases 0 & 1. All progress is tracked live in `docs/BACKEND_FEATURE_STATUS.md`.

---

## Phase 2 — Backend Foundation
- **Goal:** Establish runnable modular `backend/` workspace with configuration, structured logging, health checks, CORS, uniform error handlers, and initial Alembic setup.
- **Files:**
  - `backend/requirements.txt`, `backend/.env.example`, `backend/pytest.ini`
  - `backend/app/main.py`, `backend/app/core/{config,logging,exceptions,offline}.py`
  - `backend/app/api/{deps.py,v1/router.py,v1/health.py}`
  - `backend/app/utils/canonical.py`, `backend/app/security/{auth,crypto,keyring,sandbox}.py`
  - `backend/migrations/{env.py,script.py.mako}`
- **Verification Gate:** `GET /api/v1/health` returns `200`; invalid payloads return uniform `422` envelope; outbound socket blocked under `VISIONTRUST_OFFLINE_STRICT=true`; pytest foundation smoke tests pass.

## Phase 3 — Database & Persistence
- **Goal:** Implement all 14 normalized SQLAlchemy 2.0 ORM models, SQLite WAL pragmas, append-only ledger triggers, and initial Alembic migration.
- **Files:**
  - `backend/app/models/*.py` (`actor`, `dataset`, `model_registry`, `audit`, `shift`, `inference`, `provenance`, `ledger`, `report`)
  - `backend/migrations/versions/0001_initial_schema.py`
  - `backend/app/repositories/*.py`
- **Verification Gate:** `alembic upgrade head` builds clean SQLite schema; FK cascades/restrictions, unique constraints (`(stream_id, seq)`, `email`), and `ledger_entries` `UPDATE`/`DELETE` abort triggers verified by unit tests.

## Phase 4 — Dataset Assurance Engine
- **Goal:** Safe ZIP ingestion, COCO/YOLO/ImageFolder/Manifest parsing, SHA-256 + dHash/pHash hashing, image validation, quality metrics, duplicate & label-consistency detectors, and contributor/batch risk scoring.
- **Files:**
  - `backend/app/engines/dataset/{archive,parsers,hashing,quality,detectors}.py`
  - `backend/app/storage/{blob_store,workspace}.py`
  - `backend/app/services/dataset_service.py`, `backend/app/api/v1/datasets.py`
- **Verification Gate:** Zip-Slip/symlink/bomb payloads rejected safely (`400`); exact & near duplicates, label conflicts, corrupt images, and contributor concentrations detected on test fixtures; audit findings persisted in SQLite.

## Phase 5 — Model Assurance Engine
- **Goal:** Model registration, SHA-256 & ONNX graph/initializer fingerprinting, SafeTensors inspection, zero unsafe pickle policy, golden-input battery checks, numerical weight anomaly checks, and Tier 0/1/2 gating.
- **Files:**
  - `backend/app/engines/model/{loader,fingerprint,golden,stats,tier_gate}.py`
  - `backend/app/services/model_service.py`, `backend/app/api/v1/models.py`
- **Verification Gate:** Tested against local `mobilenet_v3_small.onnx` and malformed/modified test models; detects digest mismatch, structural invalidity, numerical anomalies, and marks unsupported higher-tier checks `UNAVAILABLE`.

## Phase 6 — Inference Assurance & Replay Protection
- **Goal:** Bounded CPU ONNX inference execution, canonical RFC 8785 binding (`input`, `model`, `preproc`, `inference`, `output`), Ed25519 receipt signing, persistent `receipt_nonces` replay enforcement, and single/batch verification.
- **Files:**
  - `backend/app/engines/inference/{runner,receipt_builder,verifier}.py`
  - `backend/app/services/inference_service.py`, `backend/app/api/v1/inference.py`
- **Verification Gate:** Receipt verification passes on unaltered input/config/output, rejects tampered fields (`INPUT_HASH`, `CONFIG_HASH`, `OUTPUT_HASH`), rejects untrusted/unpinned keys, and blocks second verification replay (`REPLAY_BLOCKED`).

## Phase 7 — Distribution Shift Analysis
- **Goal:** Reference baseline profile builder and shift comparator computing brightness, contrast, blur/Laplacian variance, RGB/HSV color distributions, PSI, BH-adjusted KS test, Wasserstein distance, and RBF-MMD.
- **Files:**
  - `backend/app/engines/drift/{profiler,metrics,classifier}.py`
  - `backend/app/services/shift_service.py`, `backend/app/api/v1/shift.py`
- **Verification Gate:** Unit & API tests confirm monotonic shift increases on brightness/blur-perturbed datasets vs baseline with honest drift disclaimers.

## Phase 8 — Provenance, Custody & Tamper-Evident Ledger
- **Goal:** Multi-actor custody hop signing & continuity verification, lineage DAG traversal, hash-chained `ledger_entries` verification, and signed `merkle_checkpoints` with O(log N) proofs.
- **Files:**
  - `backend/app/engines/provenance/{custody,lineage}.py`
  - `backend/app/engines/integrity/{ledger,merkle}.py`
  - `backend/app/services/{provenance_service,ledger_service}.py`
  - `backend/app/api/v1/{provenance,ledger}.py`
- **Verification Gate:** Broken custody digest handoffs fail verification; raw SQL tampering (via disabled-trigger test DB) is detected and localized to exact `first_bad_block`; Merkle proofs verify independently.

## Phase 9 — Assurance Reporting (JSON & PDF)
- **Goal:** Deterministic Trust Passport generation + downloadable structured JSON and offline PDF assurance reports containing asset digests, findings, limitations, and `ACCEPT / REVIEW / QUARANTINE` verdict.
- **Files:**
  - `backend/app/utils/pdf_builder.py`
  - `backend/app/services/report_service.py`, `backend/app/api/v1/reports.py`
- **Verification Gate:** JSON schema validation, Ed25519 signature verification on Trust Passports, and valid non-empty `%PDF-` output verification.

## Phase 10 — API Contract Verification & OpenAPI Readiness
- **Goal:** Full OpenAPI schema generation & alignment verification with `frontend/src/services/api/` contracts without modifying frontend components/design.
- **Verification Gate:** Export & validate OpenAPI spec cleanly; verify all endpoint paths, RBAC permissions, and error schemas match `docs/API_SPECIFICATION.md`.

## Phase 11 — Comprehensive Pytest Suite & Final Handover
- **Goal:** Execute unit, integration, security, and offline verification tests (`pytest -v`), record real command outputs without fabrication, and finalize `docs/BACKEND_FEATURE_STATUS.md`.
- **Verification Gate:** 100% of implemented tests executed and passing with zero secret leakage and clean offline execution proof.
