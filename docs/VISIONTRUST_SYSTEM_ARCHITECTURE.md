# VISIONTRUST System Architecture Proposal (SIH26228)

**Design Principle:** Clean-room synthesis of the strongest verified patterns across the five audited repositories, eliminating all identified security flaws (`weights_only=False`, Zip Slip, unpinned keys, hardcoded HMAC secrets, fake blockchain JSON, and mock endpoints).

---

## 1. System Architecture Diagram

```mermaid
flowchart TB
    UI["React 19 + TypeScript Console (Vite Offline Bundle)"] -->|REST + API Key| API["FastAPI Gateway (Pydantic v2 + RBAC + Upload Sandbox)"]
    CLI["VISIONTRUST CLI (--offline-assert)"] --> Core["Assurance Orchestrator Engine"]
    API --> Core

    subgraph CoreEngine["VISIONTRUST Core Assurance Engine (100% CPU & Air-Gapped)"]
        Ingest["Safe Ingestion Layer (Zip-Slip/Bomb Guard, COCO/YOLO/ImageFolder, Safe Model Loader)"]
        Embed["Bundled ONNX Embedder (MobileNetV3 / ResNet18 + SHA-256 Disk Cache)"]
        DataMod["Data Sentinel (Exact/Near-Dup, Label kNN, Robust OOD, DCT Trigger, Spectral, AC, Sybil)"]
        ModelMod["Model Auditor (Tier 0/1/2 Gate, 200-Probe Fingerprint, Golden Battery, Weight Stats, Real STRIP, Neural Cleanse)"]
        ShiftMod["Shift Diagnostician (KS+BH, Wasserstein, PSI, MMD, Physical Attribution, Drift vs Manipulation)"]
        ProvMod["Inference Provenance (Canonical JSON, Ed25519 Pinned Key, Replay Nonce, Seq/TS)"]
        GovMod["Governance & Blast Radius (Beta-Binomial + Weighted Fusion, Lineage DAG, Trust Passport, HTML/JSON)"]
    end

    Core --> Ingest
    Ingest --> Embed
    Embed --> DataMod
    Ingest --> ModelMod
    Embed --> ShiftMod
    Core --> ProvMod
    DataMod --> GovMod
    ModelMod --> GovMod
    ShiftMod --> GovMod
    ProvMod --> GovMod

    GovMod --> DB[("SQLite WAL DB (Findings, Nonces, Lineage DAG, Hash-Chained Ledger)")]
    GovMod --> Merkle["Merkle Tree + Signed Offline Checkpoint (.json / .html)"]
    Merkle -.->|"Optional External Anchor (when online/enterprise)"| ExtAnchor["Pluggable External Witness / Fabric Gateway"]
```

---

## 2. Component Architecture

1. **API & CLI Boundary (`visiontrust/api/`, `visiontrust/cli.py`):**
   - FastAPI serves versioned `/api/v1/*` endpoints, OpenAPI `/docs`, and prebuilt static React assets (`frontend/dist`) on single-host deployments.
   - CLI mirrors every capability with `--offline-assert` socket blocking (`cvassure/core/offline.py` pattern).
2. **Safe Ingestion & Model Access-Tier Gate (`visiontrust/ingest/`):**
   - Archive validator rejects Zip Slip (`is_relative_to`), symlinks, zip bombs (max files/uncompressed bytes/compression ratio), and oversized files.
   - `ModelHandle` enforces declared `AccessTier` (`0=BLACK_BOX`, `1=WEIGHTS`, `2=INTERNALS`) and returns structured `Finding.unavailable` rather than guessing.
   - Primary runtime: `onnxruntime` (`CPUExecutionProvider`) + `onnx.checker.check_model`. Optional Tier-2 PyTorch plugin accepts **only** TorchScript (`torch.jit.load`), SafeTensors, or `torch.load(..., weights_only=True)` — `weights_only=False` is **strictly forbidden**.
3. **Detection Suites (`visiontrust/detect/`):**
   - Isolated from any red-team/synthetic attack generators (enforced by an AST boundary test).
   - Zero retraining invariant: no optimizer ever updates contributed model weights.
4. **Cryptographic Provenance & Ledger (`visiontrust/provenance/`, `visiontrust/ledger/`):**
   - RFC 8785-style deterministic JSON canonicalization + SHA-256 + Ed25519 signatures verified strictly against pinned keys in `trusted_keyring`.
   - SQLite `ledger_blocks` protected by `BEFORE UPDATE` / `BEFORE DELETE` triggers + Merkle inclusion proofs + portable signed checkpoints.
5. **Governance & Blast Radius (`visiontrust/governance/`):**
   - Contributor/batch Beta-Binomial risk posteriors + Sybil overlap/burst detection + weighted-sum disposition (`ACCEPT` / `REVIEW` / `QUARANTINE`).
   - Persistent SQLite lineage DAG (`Contributor -> Batch -> Dataset -> Model -> Inference -> Output`) + Ed25519-signed `TrustPassport` + self-contained HTML report.

---

## 3. Data Flow Diagram

```mermaid
flowchart LR
    In["Untrusted Inputs (Dataset ZIP, Model File, Inference Log, Ref Profile)"] --> Val["Sanitizer & SHA-256 Digester"]
    Val --> DB1[("SQLite: assets & custody_hops")]
    Val --> Eng["Assurance Orchestrator"]
    Eng --> F["Structured Findings (severity, confidence, limitations, evidence)"]
    F --> Agg["Beta-Binomial + Weighted Fusion"]
    Agg --> DAG["Blast Radius DAG"]
    Agg --> Pass["Signed Trust Passport + HTML/JSON Report"]
    Pass --> Ledger["SQLite Append-Only Ledger + Merkle Root"]
    F --> DB2[("SQLite: findings & audit_runs")]
```

---

## 4. Dataset Ingestion Flow

```mermaid
flowchart TD
    Upload["POST /api/v1/datasets/ingest (ZIP or Local Confined Path)"] --> ZipCheck{"Safe ZIP Guard (is_relative_to, no symlinks, size quota)?"}
    ZipCheck -- No --> Reject["400 Bad Request + Security Finding"]
    ZipCheck -- Yes --> Detect["Auto-Detect Layout (COCO JSON / YOLO TXT / ImageFolder)"]
    Detect --> VerifyImg["PIL Image.verify() + SHA-256 + Multi-Angle pHash"]
    VerifyImg --> Embed["Bundled ONNX Embedder (disk cache keyed by SHA-256)"]
    Embed --> Detectors["Run Detectors: ExactDup, NearDup, LabelKNN, RobustOOD, TriggerDCT, Sybil, Tier-2 Spectral/AC"]
    Detectors --> ContribAgg["Contributor & Batch Beta-Binomial Risk Aggregation"]
    ContribAgg --> Persist["Store Dataset, Samples, Lineage Edges, Findings in SQLite + Append Ledger"]
```

---

## 5. Model Verification Flow

```mermaid
flowchart TD
    MIn["Model Artifact (.onnx / .ts / .safetensors / state_dict .pt) + Declared Tier (0/1/2)"] --> SafeLoad{"Safe Loader (onnx.checker / jit.load / weights_only=True)"}
    SafeLoad -- Unsafe/Corrupt --> Unusable["Return UnusableModel Finding (QUARANTINE)"]
    SafeLoad -- Valid --> Digest["Compute File SHA-256 & Compare vs Pinned Registry"]
    Digest --> Tier0["Tier 0: 200-Probe Seeded Behavioral Fingerprint + Golden Battery + Real STRIP"]
    Tier0 --> Tier1{"Access Tier >= 1?"}
    Tier1 -- No --> Unavail1["Emit UNAVAILABLE for Weight Checks"]
    Tier1 -- Yes --> WChecks["Tier 1: Per-Layer Weight Digest, Graph Hash, NaN/Inf, >4-Sigma, Kurtosis/Head Pull"]
    WChecks --> Tier2{"Access Tier == 2?"}
    Tier2 -- No --> Unavail2["Emit UNAVAILABLE for Trigger Recon & Spectral"]
    Tier2 -- Yes --> T2Checks["Tier 2: Neural Cleanse Mask Opt (or Derivative-Free ONNX Fallback) + Activation Spectral Check"]
    Unavail1 --> Fuse["Fuse Findings -> Trust Passport + Lineage + Ledger"]
    Unavail2 --> Fuse
    T2Checks --> Fuse
```

---

## 6. Inference Provenance Flow

```mermaid
sequenceDiagram
    participant Client
    participant InferenceAPI as FastAPI /inference/run
    participant Runner as ONNX ModelRunner (SHA-pinned)
    participant DB as SQLite (Nonces + Ledger)
    participant Signer as Ed25519 KeyManager

    Client->>InferenceAPI: Image bytes + model_id + preproc_config + inf_config
    InferenceAPI->>Runner: Verify model SHA-256 & run CPU inference
    Runner-->>InferenceAPI: Predictions + model_sha256
    InferenceAPI->>InferenceAPI: Hash input (SHA-256 + pHash), configs, output (canonical JSON)
    InferenceAPI->>Signer: Sign canonical receipt (seq, nonce, prev_receipt_hash, ts, hashes)
    Signer-->>InferenceAPI: Ed25519 signature (hex)
    InferenceAPI->>DB: INSERT receipt_nonces (ISSUED) + APPEND ledger_blocks + UPDATE lineage DAG
    InferenceAPI-->>Client: Signed InferenceReceipt + Merkle leaf index
```

On verification (`/api/v1/provenance/verify`), the verifier checks: (1) canonical hash recomputation of input, model, preproc config, inference config, and output; (2) Ed25519 signature strictly against the **pinned** trusted public key; (3) `receipt_nonces` DB lookup (`ISSUED` -> atomically mark `AUTHENTICATED`, rejecting `AUTHENTICATED`/unknown nonces); (4) monotonic `seq` continuity (`SEQUENCE_GAP` / `SEQUENCE_REPLAY`); (5) timestamp non-regression; and (6) `prev_receipt_hash` / Merkle inclusion.

---

## 7. Threat Model Summary (Full Details in `docs/THREAT_MODEL.md`)
Covers 6 trust boundaries: Contributor Uploads -> Ingestion Sandbox; Model Artifacts -> Safe Runtime; Inference Pipeline -> Receipt Store; Local Storage -> Ledger/DB; Operator Console -> FastAPI RBAC; Air-Gapped Host -> Network Socket Guard.

## 8. Database Schema Summary (Full DDL in `docs/DATABASE_SCHEMA.md`)
Normalized SQLite WAL schema with 10 tables: `actors`, `datasets`, `dataset_samples`, `models_registry`, `lineage_edges`, `audit_runs`, `findings`, `receipt_nonces`, `ledger_blocks` (with immutable triggers), `merkle_checkpoints`.

## 9. API Architecture Summary (Full Spec in `docs/API_ARCHITECTURE.md`)
Versioned `/api/v1/*` REST endpoints covering auth/keys, custody, datasets, models, inference/provenance, distribution shift, blast radius, ledger/checkpoints, and signed Trust Passports/reports.

---

## 10. Security Architecture
- **Zero Pickle RCE:** `weights_only=False` banned project-wide (verified by CI AST test).
- **Archive & Path Safety:** `is_relative_to()` confinement, symlink ban, decompressed byte quota, filename UUID sanitization.
- **Pinned Cryptography:** Ed25519 keys stored with `0600` POSIX / Windows ACLs; verification uses pinned keyring (`trusted_public_key`), never record-embedded keys.
- **API Hardening:** Explicit CORS origin allowlist (no `*` + credentials), API-key/JWT RBAC (`admin`, `auditor`, `contributor`, `verifier`), strict Pydantic input schemas, rate/size limits on uploads.

---

## 11. Deployment Architecture

```mermaid
flowchart LR
    subgraph Host["Air-Gapped Host / Enclave (Docker Compose or Native)"]
        Nginx["Nginx TLS/Reverse Proxy (Non-Root, Port 8443/3000)"] -->|"Proxy /api/*"| FastAPI["Uvicorn + FastAPI (Non-Root, Port 8000)"]
        Nginx -->|"Static Assets"| Dist["React Vite Build (Zero External CDNs)"]
        FastAPI --> VolDB[("Volume: /data/db (SQLite WAL)")]
        FastAPI --> VolKeys[("Volume: /data/secrets (Read-Only Pubkey / Restricted Privkey)")]
        FastAPI --> VolModels[("Volume: /data/models (Bundled ONNX Embedder + Models)")]
    end
    FastAPI -.->|"Out-of-Band Export"| USB["Offline Signed Merkle Checkpoints (USB / WORM Media)"]
```

---

## 12. Offline Operation Architecture
- **Zero Network Calls:** Enforced via `--offline-assert` / `VISIONTRUST_OFFLINE_STRICT=1` socket guard (`socket.socket`, `create_connection`, `getaddrinfo` blocked).
- **Bundled Assets:** ONNX MobileNetV3-Small / ResNet-18 embedder weights shipped inside `assets/models/` (SHA-256 verified at startup); zero `torchvision` weight auto-downloads; zero external fonts/CDN scripts in frontend or HTML reports.
- **Reproducible Offline Install:** Pinned `requirements-lock.txt` + wheelhouse builder script (`pip download` on staging machine -> `pip install --no-index --find-links wheelhouse` in air-gapped target).
