# VISIONTRUST Backend Architecture

**Project:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Stack:** Python 3.12 · FastAPI · SQLAlchemy 2.0 · Alembic · SQLite (WAL) · Pydantic v2 · ONNX Runtime · Cryptography (Ed25519) · Pytest

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    FE["VISIONTRUST React Console (Existing Frontend)"] -->|"HTTPS / JSON + Bearer Token"| API["FastAPI Gateway (/api/v1)"]
    CLI["Admin / Offline CLI & Pytest Suite"] --> Services["Application Services Layer"]
    API --> Middleware["AuthN/RBAC · Request ID · Rate/Size Guards · Error Handler"]
    Middleware --> Services

    subgraph Engines["Domain Assurance Engines (Stateless / Pure CPU)"]
        DS["engines/dataset (Zip Guard, Manifests, SHA/pHash, Quality & Label Checks)"]
        MD["engines/model (ONNX Checker, Fingerprints, Golden Battery, Layer Stats)"]
        INF["engines/inference (ORT Runner, Canonical JSON, Ed25519 Receipt Builder)"]
        DR["engines/drift (Brightness/Blur/Color, PSI, KS+BH, Wasserstein, MMD)"]
        PR["engines/provenance (Lineage DAG Query, Custody Chain Verifier)"]
        INT["engines/integrity (Hash Chain, SQLite Ledger Verifier, Merkle Proofs)"]
        REP["services/reporting (JSON & PDF Assurance Report Builder)"]
    end

    Services --> Engines
    Services --> Repos["Repositories Layer (SQLAlchemy 2.0 ORM)"]
    Services --> Storage["storage/ (Hash-Addressed Blobs & Confined Staging)"]
    Services --> Sec["security/ (Pinned Keyring, Ed25519, Password/API Key Hashing)"]
    Services --> Workers["workers/ (Bounded ThreadPoolExecutor + DB Job State)"]

    Repos --> DB[("SQLite WAL Database + Append-Only Triggers")]
```

---

## 2. Modular Backend Directory Structure

```text
backend/
  app/
    main.py                     # FastAPI factory, lifespan, middleware, router mounting, health check
    core/
      config.py                 # Pydantic BaseSettings (env vars, limits, offline guard flags)
      logging.py                # Structured JSON logger + request_id contextvar
      exceptions.py             # Domain exception hierarchy & RFC 7807 / uniform error handlers
      offline.py                # Optional outbound socket guard for strict air-gapped runtime checks
    api/
      deps.py                   # DB session, current user/API key, role RBAC dependencies
      v1/
        router.py               # Mounts all /api/v1 sub-routers
        health.py               # /health, /coverage (runtime capability status)
        auth.py                 # /auth/login, /auth/me, /admin/actors, /admin/users, /admin/api-keys
        datasets.py             # Dataset upload, list, details, samples, audit trigger, findings
        models.py               # Model register, list, details, verify trigger, audit history
        inference.py            # Inference run, history, receipts list/detail, single & batch verify
        shift.py                # Reference profiles, shift comparison run, comparisons list, findings
        provenance.py           # Custody hops/verify, dataset/model lineage, blast-radius, provenance verify
        ledger.py               # Ledger blocks, ledger verify, Merkle checkpoints create/list
        reports.py              # Report generate, list, details, JSON/PDF export, Trust Passport
    models/                     # SQLAlchemy 2.0 declarative ORM models (14 normalized tables)
    schemas/                    # Strict Pydantic v2 request/response DTOs matching API_SPECIFICATION.md
    repositories/               # Focused data-access repositories (no business logic in SQL callers)
    services/                   # Transaction boundaries, engine orchestration, ledger anchoring
    engines/
      dataset/                  # Archive validator, parsers (COCO/YOLO/Folder/Manifest), hashing, detectors
      model/                    # Safe loader (ONNX/SafeTensors), tier gate, fingerprinting, golden checks
      inference/                # CPU ONNX runner, canonical JSON builder, receipt signer & field verifier
      drift/                    # Image stats, histogram PSI, KS(+BH), Wasserstein, MMD
      provenance/               # Custody continuity verifier, lineage DAG traversal
      integrity/                # Canonical digest, ledger block hashing, Merkle tree builder/verifier
    security/
      crypto.py                 # Ed25519 sign/verify (pinned pubkey only), SHA-256 streaming
      auth.py                   # Password hashing (PBKDF2/Argon2), bearer token issue/verify, API key hash
      keyring.py                # Local signing key loader & pinned actor public-key resolver
      sandbox.py                # Path confinement (is_relative_to), Zip-Slip/bomb & upload MIME guard
    storage/
      blob_store.py             # Content-addressed artifact storage (blobs/sha256[:2]/sha256)
      workspace.py              # Scoped temporary/extracted dataset workspaces + cleanup
    workers/
      executor.py               # Bounded ThreadPoolExecutor (MAX_WORKERS) + audit_runs status tracking
    utils/
      canonical.py              # Deterministic RFC 8785-inspired JSON canonicalization & float stabilization
      pdf_builder.py            # Offline pure-Python PDF report generator (ReportLab / FPDF2)
  migrations/                   # Alembic env.py + versioned SQL schema migrations
    versions/
  tests/
    conftest.py                 # Temp SQLite DB, isolated storage dirs, offline client, synthetic assets
    unit/
    integration/
    security/
  requirements.txt              # Pinned runtime & test dependencies
  .env.example                  # Non-secret configuration template
```

---

## 3. Layering & Dependency Rules

1. **API Layer (`api/v1/`):** Parses HTTP requests via Pydantic `schemas/`, checks RBAC via `deps.py`, calls `services/`, and formats responses. Zero direct SQLAlchemy queries or file-system paths in routes.
2. **Services Layer (`services/`):** Coordinates transactions across `repositories/`, invokes pure `engines/`, emits `audit_runs`, `findings`, `lineage_edges`, and appends signed `ledger_entries`.
3. **Engines Layer (`engines/`):** Stateless algorithmic units taking typed in-memory inputs or sanitized confined paths. Engines **never** import FastAPI, SQLAlchemy sessions, or HTTP objects—enabling direct deterministic unit testing.
4. **Repositories Layer (`repositories/`):** Encapsulates parameterized SQLAlchemy queries and enforces append-only/uniqueness invariants.
5. **Security & Sandbox Layer (`security/`):** Centralizes all path sanitization, zip extraction, key loading, Ed25519 verification, and auth hashing so security controls cannot be bypassed inconsistently per endpoint.

---

## 4. File Upload & Artifact Storage Strategy

| Store | Layout | Security & Retention Policy |
| :--- | :--- | :--- |
| **Quarantine Staging** | `DATA_DIR/staging/<upload_uuid>/` | Raw multipart uploads stream in bounded chunks (`<= MAX_UPLOAD_MB`); deleted immediately on validation failure or after ingestion completes. |
| **Content-Addressed Blobs** | `DATA_DIR/blobs/<sha256[0:2]>/<sha256>` | Immutable validated models (`.onnx`, `.safetensors`), reference images, and generated PDF/JSON report artifacts. Verified on read by SHA-256. |
| **Extracted Dataset Workspace** | `DATA_DIR/datasets/<dataset_id>/` | Safe ZIP extraction rewrites filenames to deterministic normalized relative paths after `Path.resolve().is_relative_to()` check; symlinks, absolute paths, `..`, and non-image executables are rejected before disk write. |
| **Key Store** | `SECRETS_DIR/` (outside `backend/` & git) | Node Ed25519 private signing key (`0600` ACLs); public keys stored in `actors.public_key_pem` and mirrored on startup. |

---

## 5. Background Processing Strategy

- **CPU-Bound Audits Without External Brokers:** Rather than introducing Redis/Celery (which complicates offline air-gapped setup), heavy dataset audits, model verification batteries, and distribution shift runs execute via an internal bounded `ThreadPoolExecutor(max_workers=SETTINGS.MAX_WORKER_THREADS)` managed in `workers/executor.py`.
- **Job State Persistence:** Every asynchronous audit creates an `audit_runs` row with `status IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED')` before execution starts, updating `started_at_utc`, `completed_at_utc`, and `error_message` inside atomic transactions.
- **Configurable Synchronous Mode for Tests:** When `SYNC_EXECUTION=true` (used in unit/integration tests or small uploads), the service runs inline inside the same bounded step so API callers receive deterministic results immediately.

---

## 6. Error Handling & Structured Logging

- **Uniform Error Envelope:** Every 4xx/5xx error returns JSON:
  ```json
  {
    "error": {
      "code": "ZIP_SLIP_DETECTED",
      "message": "Archive contains an unsafe member path.",
      "detail": {"member": "masked"},
      "request_id": "req_9f3c2a..."
    }
  }
  ```
- **No Internal Stack Leaks:** Unhandled exceptions log full tracebacks internally tagged with `request_id` and return `500 INTERNAL_ERROR` with no raw file paths, SQL strings, or secret values exposed to clients.
- **Structured JSON Logs:** Emitted to stdout (`timestamp_utc`, `level`, `request_id`, `actor_id`, `method`, `path`, `status_code`, `duration_ms`, `event`). Sensitive headers (`Authorization`, API keys, private keys) are masked before logging.

---

## 7. Offline Operation & Verification Architecture

1. **Zero Outbound Dependencies:** No HuggingFace Hub, PyTorch Hub, Google Fonts, telemetry pings, or cloud storage SDKs are imported or invoked in core workflows.
2. **Bundled ONNX Feature Extractor:** Uses a local SHA-256-pinned ONNX MobileNetV3-Small feature extractor (`ASSETS_DIR/embedders/mobilenet_v3_small.onnx` verified offline from local workspace assets). If unavailable or unconfigured, dataset/shift engines fall back cleanly to deterministic CPU pixel/frequency descriptors and document the limitation explicitly in findings.
3. **Strict Socket Guard (`VISIONTRUST_OFFLINE_STRICT=true`):** Hooks `socket.socket` / `getaddrinfo` in strict verification mode (allowing only explicit loopback `127.0.0.1` / `::1` test bindings when needed) so automated tests prove offline operation cleanly.
