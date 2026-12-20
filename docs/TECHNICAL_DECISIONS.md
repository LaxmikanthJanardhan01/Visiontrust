# VISIONTRUST Technical Decisions (ADRs)

**Project:** VISIONTRUST — *Evidence Over Blind Trust.*

---

## ADR-001: FastAPI + SQLAlchemy 2.0 + Alembic + SQLite (WAL)
- **Decision:** Build the backend on FastAPI + Pydantic v2 + SQLAlchemy 2.0 + Alembic over SQLite in `WAL` mode.
- **Rationale:** Matches offline single-node and local workstation deployments with zero external DB server dependencies, deterministic SQL migrations via Alembic, strict foreign-key and append-only trigger enforcement, and clean future portability to PostgreSQL if multi-node scaling is later required.
- **Rejected:** Django (monolithic template overhead unnecessary behind React API), Flask (lacks native OpenAPI/Pydantic v2 contract validation), PostgreSQL-only (violates zero-setup offline single-host deployment).

## ADR-002: ONNX Runtime (`CPUExecutionProvider`) as Primary Model Format & Embedder
- **Decision:** Standardize primary inference and feature extraction on `.onnx` validated via `onnx.checker.check_model` and executed on `onnxruntime` CPU. Strictly forbid `torch.load(..., weights_only=False)`.
- **Rationale:** Pickle deserialization in `.pt`/`.pth` checkpoints allows arbitrary code execution (`__reduce__`). ONNX Runtime executes reliably on CPU without PyTorch runtime weight, and workspace benchmark assets (`mobilenet_v3_small.onnx`, `resnet50_clean.onnx`) already provide valid ONNX graphs.
- **Honest Trade-off:** Models submitted as non-ONNX formats (`SafeTensors` or raw tensor `state_dict`) support structural/statistical weight checks cleanly, whereas gradient-based white-box trigger optimization is omitted unless explicitly enabled inside an isolated optional PyTorch runtime.

## ADR-003: Canonical JSON + Ed25519 Signing with Pinned Public-Key Verification
- **Decision:** Sign inference receipts, custody events, ledger blocks, Merkle checkpoints, and Trust Passports using Ed25519 over stabilized canonical JSON SHA-256 digests (`utils/canonical.py`), verifying strictly against pinned public keys stored in `actors`.
- **Rationale:** Symmetric HMAC secrets hardcoded or shared across clients cannot prove non-repudiation, and trusting public keys embedded inside unverified records allows trivial forgery. Pinned Ed25519 keys cleanly separate signing authority from verification.

## ADR-004: Append-Only SQLite Ledger + Signed Merkle Checkpoints (No Blockchain)
- **Decision:** Use a hash-chained `ledger_entries` SQLite table guarded by `BEFORE UPDATE` / `BEFORE DELETE` triggers plus exportable Ed25519-signed `merkle_checkpoints`. Do **not** include Hyperledger Fabric or blockchain clients.
- **Rationale:** All audited components run in a local or single-authority pipeline where no multi-organization Byzantine consensus network exists. Adding mock blockchain wrappers creates false security assurances.
- **Honest Limitation:** Local SQLite triggers and hash chains prevent silent application-level edits and detect corruption, but cannot stop a privileged OS administrator who overwrites the database file unless a signed Merkle checkpoint was exported out-of-band beforehand.

## ADR-005: Bounded In-Process Thread Pool + Database Job State
- **Decision:** Use Python `concurrent.futures.ThreadPoolExecutor` (`workers/executor.py`) combined with `audit_runs` status tracking in SQLite instead of Celery + Redis/RabbitMQ.
- **Rationale:** Heavy upload extraction, hashing, ONNX inference, and statistical comparisons release GIL across NumPy/SciPy/ORT C extensions and run cleanly inside one process without external broker daemons in air-gapped environments.

## ADR-006: Statistical & Perceptual Detectors with Honest Access-Tier Degradation
- **Decision:** Implement transparent CPU detectors (SHA-256 exact dedup, dHash/pHash near-dedup, image quality & exposure/blur/frequency anomalies, embedding kNN label consistency, PSI/KS-BH/Wasserstein/MMD shift) gated by `AccessTier (0, 1, 2)`. Unsupported checks emit explicit `UNAVAILABLE` reasons.
- **Rationale:** Every finding reports empirical statistics and calibrated caveats rather than overstated "100% backdoor detection" claims. Dataset anomalies and statistical shift are surfaced as triage evidence (`ACCEPT` / `REVIEW` / `QUARANTINE`), not proof of malicious compromise.

## ADR-007: Offline Pure-Python PDF + JSON Assurance Reporting
- **Decision:** Generate structured JSON reports plus offline PDF reports using pure-Python `reportlab` or `fpdf2` (with zero Chromium/Playwright/LaTeX or external font downloads).
- **Rationale:** Guarantees deterministic offline report generation with compact footprint (`< 5 MB` library dependency) across Windows and Linux containers.

## ADR-008: Clean-Room Implementation Preserving Reference Assets Safely
- **Decision:** Author all `backend/` source modules independently without copying source files from `references/` (since reference repos lack on-disk OSI `LICENSE` files). Keep `references/` intact read-only; leverage verified permissive ONNX/synthetic test assets cleanly for automated backend test fixtures.

---

## ADR-009: Bounded Worker Execution & Process-Restart Recovery (Correction to ADR-005)
- **Decision:** Replace naive `ThreadPoolExecutor` submission with a bounded execution guard (`workers/executor.py`) enforcing `MAX_WORKERS` concurrency and a bounded pending queue (`MAX_QUEUED_JOBS`) backed by `threading.BoundedSemaphore`.
- **Job Lifecycle States:** Every background job transitions strictly through `QUEUED -> RUNNING -> COMPLETED | FAILED | INTERRUPTED`.
- **Process-Restart Recovery:** On FastAPI startup lifespan initialization (once `audit_runs` is active in Phase 3+), any persisted job still marked `QUEUED` or `RUNNING` from a prior terminated process is transitioned atomically to `INTERRUPTED` with an explicit diagnostic reason so operators can safely re-trigger it without ghost locks.
- **Resource Protection:** Prevents unbounded memory growth from stacked multipart uploads or concurrent tensor allocations. Excess submissions fail fast with HTTP `503 JOB_QUEUE_FULL`.

## ADR-010: Domain-Separated Canonical JSON & Ed25519 Key Lifecycle (Refinement to ADR-003)
- **Canonicalization Scheme:** VISIONTRUST specifies deterministic JCS-inspired canonical UTF-8 JSON (`app/utils/canonical.py`):
  1. Recursively validate finite numbers (`math.isfinite`), normalizing `-0.0` to `0.0` and rejecting `NaN`/`Infinity` (`CanonicalizationError`).
  2. Normalize dict keys to strings and sort keys lexicographically by Unicode code point.
  3. Serialize cleanly via compact UTF-8 JSON (`separators=(",", ":")`, `ensure_ascii=False`, `allow_nan=False`).
- **Exact Signed Bytes & Domain Separation:** Signatures are **never** computed over bare JSON alone. Every signature covers:
  `signed_bytes = b"VISIONTRUST:v1:" + domain.encode("ascii") + b"\x00" + sha256(canonical_json_utf8).digest()`
  Supported domains: `INFERENCE_RECEIPT`, `CUSTODY_EVENT`, `LEDGER_ENTRY`, `MERKLE_CHECKPOINT`, `TRUST_PASSPORT`, `FOUNDATION_TEST`. This guarantees a valid signature for one object type cannot be replayed in another context.
- **Key Pinning, Rotation & Revocation:** Signing keys (`Ed25519`) live outside source control and SQLite; verification resolves the signer strictly against pinned SPKI `public_key_pem` + `public_key_sha256` in `actors` (never trusting embedded keys). Key rotation enrolls a new key/actor while marking superseded actors `REVOKED` so new signatures are rejected while historical audits remain traceable.

## ADR-011: Per-Connection SQLite Integrity & Trigger Limitations (Refinement to ADR-001 & ADR-004)
- **Connection Enforcement:** A SQLAlchemy `connect` event listener executes `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = FULL`, and `PRAGMA busy_timeout = 5000` on **every** raw DBAPI connection so read/write pool connections never silently drop foreign-key enforcement.
- **Concurrency:** WAL mode allows concurrent readers alongside serialized writers without immediate `database is locked` errors under `busy_timeout`.
- **Append-Only Trigger Limitations:** `BEFORE UPDATE` and `BEFORE DELETE` SQLite triggers enforce append-only semantics at the database SQL layer only. They **cannot** prevent an administrator or attacker with direct OS filesystem write access from editing/replacing the `.sqlite3` / `-wal` file or dropping triggers offline. External witness protection relies on exporting signed `merkle_checkpoints` out-of-band.

## ADR-012: Strict AccessTier Contract & Resource Caps (Refinement to ADR-006)
- **Tier Definitions:**
  - **Tier 0 (Black-Box / Artifact Identity):** Whole-file SHA-256 verification, ONNX `onnx.checker` structural validation (if readable format), seeded deterministic input-output probes, golden-input behavioral battery, and black-box output entropy checks.
  - **Tier 1 (Weights & Topology):** Everything in Tier 0 plus layer/initializer digests, computational graph topology hashing, and weight numerical distribution checks (`NaN`/`Inf`, variance/kurtosis outliers).
  - **Tier 2 (Internals & White-Box Probes):** Everything in Tier 1 plus internal feature/activation extraction and bounded sensitivity/trigger reconstruction checks where supported by runtime.
- **Resource Limits:** Configurable caps (`MAX_UPLOAD_MB=250`, `MAX_MODEL_MB=512`, `MAX_BEHAVIORAL_PROBES=200`, `INFERENCE_TIMEOUT_SEC=15`).
- **Explicit `UNAVAILABLE` Semantics:** Whenever an inspection requires a higher `AccessTier` than granted (`declared_access_tier`), the evaluator emits status `UNAVAILABLE` with an explicit machine-readable code (`INSUFFICIENT_ACCESS_TIER`) and human-readable reason rather than omitting the check or returning placeholder values.

