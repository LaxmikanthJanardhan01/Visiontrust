# VISIONTRUST Backend Requirements

**Project:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Scope:** Phase 0 Audit Findings & Phase 1 Functional / Non-Functional Backend Requirements

---

## 1. Phase 0 Audit Summary — Existing Workspace & Assets

An inspection of the workspace establishes the exact baseline that the backend must support without altering existing frontend code, reference assets, datasets, or models:

### 1.1 Existing Frontend & API Expectations (`frontend/`)
- **Implemented Stack:** React 19 + TypeScript + Vite + Tailwind CSS v4 (`frontend/dist` built cleanly).
- **UI Workflows & Routes:** 38 client routes across 8 functional areas (`Dashboard`, `Dataset Assurance`, `Model Assurance`, `Inference Assurance`, `Distribution Shift`, `Provenance & Integrity`, `Reports`, `Administration`), centered on the workflow:
  `DATA -> MODEL -> INFERENCE -> DISTRIBUTION SHIFT -> PROVENANCE -> TRUST REPORT`.
- **Service Adapter (`frontend/src/services/api/`):** Consumes `VITE_API_BASE_URL` (default `/api/v1`) and defines typed expectations matching `frontend/src/types/*.ts`:
  - `Disposition`: `'ACCEPT' | 'REVIEW' | 'QUARANTINE' | 'UNAVAILABLE'`
  - `Severity`: `'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'`
  - `AccessTier`: `0` (Black-Box), `1` (Weights), `2` (Internals)
  - `ActorRole`: `'admin' | 'auditor' | 'contributor' | 'model_authority' | 'verifier'`
  - **Key Architectural Finding:** Several frontend routes are purely visual/navigational projections over unified backend resources (e.g., `/`, `/security`, `/activity`, `/datasets/:id`, `/datasets/:id/audit`, `/ledger/blocks/:index`, `/admin/*`). They do **not** require 38 separate backend services; they map cleanly to **9 cohesive backend domain routers** (`auth`, `admin`, `datasets`, `models`, `inference`, `shift`, `provenance`, `ledger`, `reports`) plus `/health`.

### 1.2 Existing Reference Assets, Models & Schemas (`references/`)
- **ONNX Models:**
  - `references/visionguard/mobilenet_v3_small.onnx` (318 KB) + `.onnx.data` (10.19 MB) and `registered_mobilenet_v3.onnx`
  - `references/cipherlens/data/samples/resnet50_clean.onnx` (242 KB) + `.onnx.data` (102.17 MB)
- **PyTorch / Demo Model Fixtures (read-only benchmark/test fixtures):**
  - `references/visionguard/real_assets/benchmark/models/registered_resnet18.pt`, `substituted_resnet18.pt`
  - `references/visionguard/demo_assets/models/registered_traffic_model.pt`, `substituted_traffic_model.pt`
  - `references/cvassure/tier1_*.pt` and `cvassure/assets/encoder_resnet18.pt`
- **Sample Datasets & Annotations:**
  - Clean & poisoned synthetic PNG datasets (`references/trustlayer/backend/data/datasets/...`)
  - COCO-format sample annotations (`references/visionguard/real_assets/benchmark/real_coco_detection/annotations/instances.json`, `references/cipherlens/data/samples/annotations/instances_samples.json`)
  - Procedural dataset generators (`SYNTH-10` / synthetic traffic sign & shape patterns)
- **JSON Schemas & Tests (reference contracts):**
  - `references/visionguard/schemas/*.schema.json` (`finding`, `trust_passport`, `data_sentinel_result`, `model_auditor_result`, `provenance_result`, `shift_result`)
  - `references/cvassure/docs/assurance-finding.schema.json`
  - Comprehensive pytest patterns across `references/trustlayer/backend/tests/`, `references/cvassure/tests/`, and `references/visionguard/tests/`.
- **Licensing Constraint:** Reference repositories lack OSI `LICENSE` files on disk. VISIONTRUST backend modules MUST be clean-room independent implementations (no copy-paste of reference source files) while reusing permissive standard Python libraries and non-commercial/COCO-compatible test fixtures appropriately documented.

### 1.3 Host Python Environment Baseline
- Verified Python `3.12.10` (`pip 25.0.1`) with `numpy`, `onnxruntime`, `pillow`, `PyYAML`, `anyio`.
- Core web, DB, migration, crypto, statistical, and PDF packages (`fastapi`, `uvicorn`, `sqlalchemy`, `alembic`, `pydantic`, `cryptography`, `scipy`, `scikit-learn`, `imagehash`, `reportlab`/`fpdf2`, `pytest`, `httpx`) will be declared in `backend/requirements.txt` with explicit version constraints for offline wheelhouse reproducibility.

---

## 2. Frontend Workflow to Backend Capability Mapping

| Frontend Route Group | Backend Domain Router | Core Backend Capability |
| :--- | :--- | :--- |
| `/` , `/security`, `/activity` | `health`, `datasets`, `models`, `ledger`, `reports` | Aggregated posture counts, recent ledger/audit events, service health & runtime info |
| `/datasets*` (6 routes) | `datasets` | Secure ZIP/image upload, manifest parsing, SHA-256 & perceptual hashing, quality/anomaly/label checks, findings & sample queries |
| `/models*` (5 routes) | `models` | Model artifact registration, SHA-256 & graph/tensor fingerprinting, ONNX structural check, golden-input battery, anomaly stats |
| `/inference*` (5 routes) | `inference` | Validated CPU ONNX inference, canonical receipt generation, Ed25519 signing, SQLite nonce replay protection, verification |
| `/shift*` (4 routes) | `shift` | Reference profile creation, brightness/contrast/blur/color/embedding shift metrics (PSI, KS, Wasserstein, MMD), findings |
| `/provenance/*`, `/ledger*`, `/trust-passport` (8 routes) | `provenance`, `ledger` | Custody hop signing/verification, dataset/model lineage DAG, hash-chained ledger, Merkle checkpoints, signed passport verification |
| `/reports*` (2 routes) | `reports` | Deterministic JSON and PDF assurance report generation, export, and signature metadata |
| `/admin/*`, `/login` (5 routes) | `auth`, `admin` | User login/session tokens, actor key registry, user management, API key issuance/revocation |

---

## 3. Functional Requirements

### FR-01: Authentication, Actors & Access Control
- **FR-01.1:** Support role-based access control (`admin`, `auditor`, `contributor`, `model_authority`, `verifier`) via Bearer user tokens or hashed API keys.
- **FR-01.2:** Manage organizational signing `actors` (Ed25519 public key registration, key fingerprint `public_key_sha256`, active/revoked lifecycle).
- **FR-01.3:** Store salted password hashes (PBKDF2-HMAC-SHA256 / Argon2id) for `users` and SHA-256 digests with display prefixes for `api_keys`—never plaintext secrets.

### FR-02: Dataset Assurance Engine
- **FR-02.1:** Accept `.zip` archives or structured manifest uploads with strict MIME, extension, file-count, compression-ratio, uncompressed-size, symlink, and `is_relative_to()` path confinement checks. Never execute uploaded files.
- **FR-02.2:** Support COCO JSON, YOLO TXT, ImageFolder, and explicit JSON/CSV manifest layouts with contributor/batch metadata extraction.
- **FR-02.3:** Compute image SHA-256, perceptual hashes (dHash/pHash), pixel validity (`PIL.Image.verify()` + `MAX_IMAGE_PIXELS`), dimensions, corrupt-file handling, and metadata stats.
- **FR-02.4:** Detect exact duplicates (SHA-256 collisions), near-duplicates (Hamming distance on pHash/dHash), basic label-consistency issues (duplicate/near-duplicate cross-label conflicts and embedding kNN margin disagreements where embeddings are computed), image quality/patch anomalies (high-frequency DCT/border anomaly scores, extreme exposure/blur outliers), and contributor/batch concentration statistics.
- **FR-02.5:** Emit findings strictly framed as **evidence for human review**, never claiming proof of malicious intent. Persist all audit runs, samples, and findings in SQLite.

### FR-03: Model Assurance Engine
- **FR-03.1:** Register `.onnx` models (primary) and optionally SafeTensors / Tensor `state_dict` (`weights_only=True` only when PyTorch is explicitly enabled). Never load untrusted arbitrary pickles (`weights_only=False` strictly forbidden).
- **FR-03.2:** Compute whole-file SHA-256, weight tensor digests (where tensor/initializer access exists at Tier >= 1), and structural graph hash (`onnx.checker.check_model` + topological node/initializer digest).
- **FR-03.3:** Enforce declared `AccessTier` (`0` = black-box, `1` = weights/initializers, `2` = internals/probes) and mark checks above the granted tier as `UNAVAILABLE` with explicit reason rather than guessing or fabricating values.
- **FR-03.4:** Run golden-input deterministic behavioral tests (cosine/L1 logit agreement on configured reference inputs), weight numerical health checks (NaN/Inf, extreme outlier kurtosis/std), and bounded black-box trigger sensitivity / entropy probes where configured.
- **FR-03.5:** Explicitly state in all outputs and reports that matching SHA-256 proves file identity against a trusted reference digest, **not** functional safety or absence of backdoors.

### FR-04: Inference Assurance & Cryptographic Receipts
- **FR-04.1:** Validate inference input images, resolve a registered active ONNX model, run bounded CPU inference (`onnxruntime.InferenceSession`), and bind:
  - `input_sha256` (+ `input_phash`), `model_id`, `model_digest_sha256`
  - `preproc_config_hash` (canonical JSON SHA-256 of resize/crop/normalization/color order)
  - `inference_config_hash` (canonical JSON SHA-256 of thresholds, runtime provider, execution parameters)
  - `output_sha256` (canonical JSON SHA-256 of normalized predictions)
  - `stream_id`, monotonic `seq`, CSPRNG `nonce`, `timestamp_utc`, `prev_receipt_hash`
- **FR-04.2:** Sign the canonical RFC 8785-style receipt digest with the node's Ed25519 private key and record the nonce atomically in `receipt_nonces` (`ISSUED`).
- **FR-04.3:** Provide single and batch verification APIs that recompute every binding hash, verify the Ed25519 signature strictly against a **pinned** trusted public key in `actors`, enforce monotonic `seq` / timestamp bounds, and enforce stateful replay protection (`ISSUED` -> `AUTHENTICATED`; second consumption returns `REPLAY_BLOCKED`).
- **FR-04.4:** Explicitly state that cryptographic signatures authenticate provenance, integrity, and non-replay of recorded artifacts—they do **not** guarantee model prediction truthfulness.

### FR-05: Distribution Shift Analysis
- **FR-05.1:** Compute and store baseline `reference_profiles` capturing brightness, contrast, Laplacian sharpness, RGB/HSV channel histograms, and (when an ONNX feature extractor is configured) embedding summary distributions.
- **FR-05.2:** Compare target datasets or inference windows against a reference profile using Population Stability Index (PSI), two-sample Kolmogorov-Smirnov (KS) test with Benjamini-Hochberg FDR p-value adjustment, 1D Wasserstein distance, and RBF-kernel Maximum Mean Discrepancy (MMD with permutation p-value) on feature embeddings when available.
- **FR-05.3:** Classify results conservatively (`NO_MATERIAL_SHIFT`, `OPERATIONAL_DRIFT`, `SUSPICIOUS_ANOMALY`) with clear disclaimers distinguishing statistical drift from confirmed model failure.

### FR-06: Provenance, Custody & Tamper-Evident Ledger
- **FR-06.1:** Record dataset and model lineage edges (`contributor -> batch -> dataset -> model -> inference`) and compute upstream/downstream impact queries.
- **FR-06.2:** Maintain multi-actor signed custody handoff chains (`custody_events`) verifying signature validity and `output_digest == next.input_digest` continuity.
- **FR-06.3:** Maintain an append-only SQLite `ledger_entries` hash chain protected by database `BEFORE UPDATE`/`BEFORE DELETE` triggers and Ed25519 block signatures, plus periodic signed `merkle_checkpoints` with O(log N) inclusion proofs.
- **FR-06.4:** Document honestly that a local SQLite ledger is tamper-evident under independent checkpoint export, **not** immutable against a privileged OS/storage administrator capable of rewriting raw files and dropping local triggers without an external checkpoint copy. No blockchain/Hyperledger Fabric dependency is included.

### FR-07: Assurance Reporting & Dispositions
- **FR-07.1:** Compute evidence-backed asset dispositions (`ACCEPT`, `REVIEW`, `QUARANTINE`) using transparent, configurable thresholds and explicit uncertainty/limitations.
- **FR-07.2:** Generate downloadable structured **JSON** and **PDF** assurance reports containing asset identities/digests, audit timestamps, findings, severities, evidence objects, verification statuses, explicit limitations, and disposition recommendation. Never fabricate missing metrics.

---

## 4. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Offline Operation** | 100% functional without internet access; optional `VISIONTRUST_OFFLINE_STRICT=true` socket guard verifies zero outbound network dependencies at runtime; local wheelhouse install supported. |
| **CPU Compatibility** | All inference, embedding, statistical drift, and cryptographic operations run on standard x86_64/ARM64 CPUs using `onnxruntime` (`CPUExecutionProvider`), NumPy, SciPy, and Pillow without GPU requirements. |
| **Persistence & Schema Integrity** | Normalized SQLite WAL database (`PRAGMA foreign_keys=ON`, `synchronous=FULL`); all DDL changes managed exclusively via Alembic migrations. |
| **Bounded Resources** | Strict caps on upload size (`MAX_UPLOAD_MB=250`), archive extraction (`MAX_EXTRACT_FILES=10000`, `MAX_EXTRACT_BYTES=1GB`), image pixel limits (`MAX_IMAGE_PIXELS=25M`), model file size (`MAX_MODEL_MB=512`), and inference timeout/memory bounds. |
| **Security & Secrets** | Zero secrets in git or responses; signing keys stored outside repo with restricted permissions; CORS restricted to explicit configured origins; sanitized error responses with correlation `request_id`. |
| **Observability** | Structured JSON logs (`timestamp`, `level`, `request_id`, `actor_id`, `module`, `event`, `duration_ms`) with zero raw secrets/tokens logged. |
| **Testability** | Comprehensive `pytest` suite runnable offline using in-memory/temp SQLite, procedural test datasets, and real local ONNX test fixtures. |
