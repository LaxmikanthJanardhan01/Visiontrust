# Repository Analysis — Five SIH26228 Reference Implementations

**Audit Date:** 2026-12-20  
**Scope:** Research-only source-code audit of `references/cvassure`, `references/sih-prototype`, `references/cipherlens`, `references/visionguard`, and `references/trustlayer`.  
**Methodology:** Direct source inspection (AST parsing, static security scan, ONNX Runtime verification, and execution-flow tracing). No README claims were accepted without locating and reading the underlying implementation.

---

## Executive Inventory Summary

| Repository | Latest Commit (Observed) | Files (Total / Non-Binary) | Python Files (AST Verified) | Backend Stack | Frontend Stack | Persistence | License File Present? |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **`cvassure`** | `304db60` (2026-09-30) | 135 / 96 | 71 (0 syntax errors) | Flask + CLI | Vanilla HTML/JS/CSS ([web/](file:///c:/trust%20wrothy/references/cvassure/web/app.js)) | Flat files (`results/web_runs/`, `.jsonl`) | **None** |
| **`sih-prototype`** | `afbcb12` (2026-10-01) | 748 / 263 | 68 (0 syntax errors) | FastAPI + Uvicorn | React 19 + TypeScript + Vite ([frontend/](file:///c:/trust%20wrothy/references/sih-prototype/frontend/package.json)) | Local JSON files (`fabric_ledger.json`, in-memory registry default) | **None** |
| **`cipherlens`** | `0edaf77` (2026-10-12) | 142 / 120 | 85 (0 syntax errors) | Python library + Streamlit | Streamlit multipage UI ([cipherlens/ui/](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/ui/streamlit_app.py)) | SQLite (`ledger_entries` table) | **None** |
| **`visionguard`** | `9586ef0` (2026-10-02) | 282 / 138 | 61 (0 syntax errors) | FastAPI + Vercel (`api/index.py`) | React + TypeScript + built `web/` bundle | In-memory dict + `runs/` JSON/JSONL files | **None** |
| **`trustlayer`** | `0cbfe9f` (2026-09-29) | 251 / 72 | 32 (0 syntax errors) | FastAPI + Uvicorn | React + TypeScript + Vite ([frontend/](file:///c:/trust%20wrothy/references/trustlayer/frontend/package.json)) | SQLite (`trustlayer.db` with triggers) | **None** (README badge links missing `LICENSE`) |

---

## 1. `references/cvassure`

### Folder & Entry-Point Architecture
- **Packaging:** [pyproject.toml](file:///c:/trust%20wrothy/references/cvassure/pyproject.toml) (`requires-python >= 3.11`, scripts `cvassure = cvassure.cli:main`, `cvassure-web = cvassure.webapp:main`).
- **Core Runtime:**
  - [cvassure/pipeline.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/pipeline.py): `run_audit()` orchestrates data ingestion, data detectors, shift detector, model detectors, contributor/batch aggregation, receipt verification, hash-chained audit logging, and self-contained HTML report generation.
  - [cvassure/webapp.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/webapp.py) + [web/app.js](file:///c:/trust%20wrothy/references/cvassure/web/app.js): Local Flask console (864 lines) with real calls to `data_suite.run_all`, `model_suite.run_all`, `verify_log`, and `custody`.
- **Subsystems:**
  - `core/`: [schemas.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/core/schemas.py) (`Finding` frozen dataclass enforcing `BANNED_JARGON` and numeric evidence), [hashing.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/core/hashing.py) (`canonical_json`, `sha256_hex`, `file_digest`), [offline.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/core/offline.py) (`assert_offline()` socket-blocking guard).
  - `ingest/`: `coco.py`, `yolo.py`, `folder.py`, `dataset.py`, `contributors.py`, [models.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/ingest/models.py) (`ModelHandle` tier gate 0/1/2, `OnnxModel`, `TorchScriptModel`, `BlackBoxModel`, `UnusableModel`).
  - `detect/`: [near_duplicate.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/near_duplicate.py), [ood.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/ood.py), [label_noise.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/label_noise.py), [trigger_freq.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/trigger_freq.py), [spectral_signature.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/spectral_signature.py), [contributor.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/contributor.py), [fingerprint.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/fingerprint.py), [weight_digest.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/weight_digest.py), [weight_stats.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/weight_stats.py), [trigger_recon.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/trigger_recon.py), [shift.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/shift.py), [embed.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/detect/embed.py) (bundled `encoder_resnet18.pt` 44.8 MB + `HandcraftedEncoder` fallback).
  - `provenance/`: [receipts.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/provenance/receipts.py) (Ed25519 + pHash + preproc/inference config hashes), [verify.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/provenance/verify.py), [custody.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/provenance/custody.py) (multi-organization handoff chains).
  - `report/` & `score/`: `audit.py`, `build.py`, `html.py`, `metrics.py`, `calibrate.py`, `evaluate.py`, `plots.py`, `tables.py`.
  - `attack/`, `datasets/`, `experiments/`, `configs/attacks/`, `ppt_build/`: Red-team generators and evaluation harness (isolated from `detect/` by AST test [tests/test_isolation.py](file:///c:/trust%20wrothy/references/cvassure/tests/test_isolation.py)).

### Strengths, Gaps, and Unused/Incomplete Modules
- **Strengths:** Strict access-tier gating (`AccessDenied` -> `Finding.unavailable`), Beta-Binomial contributor/batch risk posterior (`beta_binomial_risk`), multi-angle pHash + embedding cosine near-duplicate clustering, genuine Neural Cleanse mask+pattern gradient optimization (with derivative-free fallback for ONNX), permutation MMD + BH-corrected KS shift attribution, multi-org `CustodyChain`, and `--offline-assert` socket block.
- **Gaps/Weaknesses:**
  - **Zip Slip** in [cvassure/webapp.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/webapp.py#L143) (`zf.extractall(dest)` without path validation) and **arbitrary local path reading** in `_resolve_local_path`.
  - **Unsafe deserialization** in [cvassure/ingest/models.py](file:///c:/trust%20wrothy/references/cvassure/cvassure/ingest/models.py#L330) (`torch.load(..., weights_only=False)`).
  - **No database** (flat JSON/JSONL files), **no persistent cross-run nonce store** (`verify_log` checks nonces only within one file), **no Merkle tree**, **no blast-radius DAG**, **no user auth**.
  - **Unused/Non-runtime artifacts:** `ppt_build/` (slide generation scripts and images) and pre-saved root `.pt`/`.zip`/`.json` artifacts (`poisoned_dataset_variant2.zip`, `tier1_*.pt`); `results/` directory referenced in `README.md` is not committed.

---

## 2. `references/sih-prototype`

### Folder & Entry-Point Architecture
- **Packaging:** [requirements.txt](file:///c:/trust%20wrothy/references/sih-prototype/requirements.txt), [Dockerfile](file:///c:/trust%20wrothy/references/sih-prototype/Dockerfile), [Dockerfile.frontend](file:///c:/trust%20wrothy/references/sih-prototype/Dockerfile.frontend), [docker-compose.yml](file:///c:/trust%20wrothy/references/sih-prototype/docker-compose.yml), [render.yaml](file:///c:/trust%20wrothy/references/sih-prototype/render.yaml).
- **Backend & Frontend:**
  - [app/server.py](file:///c:/trust%20wrothy/references/sih-prototype/app/server.py): FastAPI server (865 lines) with Swagger UI, serving built React `frontend/dist` or `app/static`.
  - `frontend/src/`: React 19 + TypeScript + Recharts + Tailwind v4 (`AssuranceOverview`, `DataIntegrityPage`, `ModelIntegrityPage`, `InferenceIntegrityPage`, `DistributionShiftPage`, `FindingsEvidencePage`, `ContributorRiskPage`, `AuditTrailPage`, `BlockchainLedgerPage`, `ReportsPage`, `SystemCoveragePage`).
- **Core Modules (`cv_assurance/`):**
  - `data/`: `ingester.py` (COCO/YOLO/VisDrone/Manifest), `duplicates.py` (SHA-256 + pHash/dHash + SSIM + MAE), `label_integrity.py` (ROI+context color histogram features + k-NN + centroid margin), `ood_detector.py` (IsolationForest on color/histogram/Laplacian features), `backdoor_data.py` (corner checkerboard/solid patch + 2D FFT peaks + diagonal watermark residual), `contributor_risk.py`.
  - `model/`: `hasher.py` (`weights_only=True`), `model_loader.py` (only reconstructs `DummyCVModel` 4-class CNN for `.pt`), `whitebox_analyzer.py`, `fingerprint.py`, `backdoor_probe.py`, `benchmark.py`.
  - `provenance/`: `crypto_binding.py` (HMAC-SHA256 with `DEMO_SECRET_KEY`, `ReplayProtectionRegistry`).
  - `shift/`: `distribution_test.py` & `environmental.py` (KS + Wasserstein across 4 proxy dimensions).
  - `governance/`: `engine.py`, `audit_chain.py`, `report_schema.py`.
  - `blockchain/`: [blockchain/client/fabric_client.py](file:///c:/trust%20wrothy/references/sih-prototype/blockchain/client/fabric_client.py), `anchor_service.py`, `verifier.py`, `merkle.py`, `chaincode/assurance/src/assuranceContract.ts`, `network/docker-compose-fabric.yml`.

### Strengths, Gaps, and Misleading/Incomplete Modules
- **Strengths:** Rich React forensics UI, VisDrone/COCO/YOLO ingestion, 3-tier duplicate check (SHA-256 -> pHash/dHash -> SSIM/MAE), path confinement (`resolve_project_path`), `weights_only=True` on PyTorch loads, and real `MerkleTree` inclusion proof helper.
- **Critical Gaps:**
  - **Simulated Blockchain:** `FabricClient` in [fabric_client.py](file:///c:/trust%20wrothy/references/sih-prototype/blockchain/client/fabric_client.py) claims `status="CONNECTED"` to `"Hyperledger Fabric (Permissioned/Air-Gapped)"` while never communicating with any Fabric peer/orderer; it reads/writes a local JSON file (`fabric_ledger.json`). The TypeScript chaincode and `docker-compose-fabric.yml` are disconnected from the Python backend.
  - **Symmetric HMAC + Hardcoded Secret:** `CryptographicProvenanceEngine` uses HMAC-SHA256 (not asymmetric Ed25519) defaulting to `DEMO_ONLY_AIRGAPPED_HMAC_SECRET_DO_NOT_USE_IN_PROD`.
  - **In-memory replay registry in API:** `app/server.py` instantiates `ReplayProtectionRegistry()` with no `registry_file`, losing replay state on restart.
  - **Static/Mock API responses:** `/api/audit/verify` falls back to hardcoded events; `/api/visual_evidence/list` returns static metrics; `/api/benchmark/summary` & `/api/model/benchmark` return static precomputed JSON files (and `data/ground_truth/evaluation_metrics.json` shows severe FP rate on duplicates: 48 FPs, precision 0.1111, and contributor_A falsely flagged HIGH!).
  - **Duplicate/Legacy Artifacts:** Both `app/static/` and `frontend/` UIs exist; `cv_assurance/blockchain/__init__.py` is an empty/shim package alongside top-level `blockchain/`.

---

## 3. `references/cipherlens`

### Folder & Entry-Point Architecture
- **Packaging:** [pyproject.toml](file:///c:/trust%20wrothy/references/cipherlens/pyproject.toml), [requirements.txt](file:///c:/trust%20wrothy/references/cipherlens/requirements.txt), [Dockerfile](file:///c:/trust%20wrothy/references/cipherlens/Dockerfile).
- **Orchestrator & UI:**
  - [cipherlens/pipeline.py](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/pipeline.py): `run_pipeline()`.
  - [cipherlens/ui/streamlit_app.py](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/ui/streamlit_app.py) + 5 pages (`1_Dataset_Analysis.py` .. `5_Audit_Ledger.py`).
- **Core Modules:**
  - `ingestion/`: `coco_loader.py`, `yolo_loader.py`, `inference_log_loader.py` (PyArrow JSONL), `model_loader.py` (`safe_torch_load` with `weights_only=True`, `onnx.checker.check_model`), `sandbox.py` (Docker dry-run loader).
  - `data_integrity/`: `backbone.py` (bundled `models_cache/backbone/resnet18.pt`, 46.8 MB), `spectral_signature.py` (SVD + IQR), `activation_clustering.py` (PCA + 2-means), `label_consistency.py`, `dedup.py` (cosine distance), `sybil.py` (cross-contributor overlap + burst velocity), `aggregator.py`.
  - `model_integrity/`: `access_tier.py`, `neural_cleanse.py`, `strip.py`, `weight_checks.py`, `detector_bridge.py` (`FasterRCNNSurrogate`).
  - `distribution_shift/`: `energy_ood.py`, `ks_test.py`, `mmd.py`.
  - `provenance/`: `crypto.py` (Ed25519 + canonical JSON), `ledger.py` (SQLite `ledger_entries` + checkpoint export), `merkle.py`.
  - `governance/`: `disposition.py` (weighted risk fusion), `report_builder.py` (JSON Schema validation), `coverage_statement.py`.
  - `redteam/`: `build_trojan_model.py`, `inject_badnets.py`, `tamper_inference.py`.

### Strengths, Gaps, and Deceptive / Incomplete Implementations
- **Strengths:** Weighted risk fusion (`disposition.py`), SQLite `ProvenanceLedger` with Merkle tree & tamper localization, `safe_torch_load` (`weights_only=True`) + `onnx.checker.check_model`, Sybil burst/overlap heuristics, bundled ResNet-18 backbone, Energy-OOD + multi-scale RBF MMD, and honest [docs/VALIDATION_TRAIL.md](file:///c:/trust%20wrothy/references/cipherlens/docs/VALIDATION_TRAIL.md).
- **Critical Gaps:**
  - **Neural Cleanse & STRIP in production code are stubs/proxies:** [neural_cleanse.py](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/model_integrity/neural_cleanse.py#L42-L93) does **not** optimize triggers; it computes `1000.0 / L1(last_layer.weight)`. [strip.py](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/model_integrity/strip.py#L20-L82) feeds pure random noise (`torch.randn`) rather than superimposing real candidate images onto clean backgrounds. Meanwhile `tests/redteam/test_scenario_b_trojaned_model.py` tests separate code in `redteam/build_trojan_model.py`!
  - **Trust-the-embedded-key Cryptographic Flaw:** [crypto.py](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/provenance/crypto.py#L180-L185) `verify_provenance_record()` verifies the signature using `record_dict.get("public_key")` supplied **inside the untrusted record** rather than a pinned root public key!
  - **Ephemeral signing in `pipeline.py`:** `run_pipeline()` generates an ephemeral keypair (`generate_keypair()`), throws away the public key, and sets `"config_hash": "dummy_hash_for_mvp"`.
  - **No replay/nonce/sequence control** on inference logs.
  - **Broken Docker sandbox command:** `sandbox.py` runs `pip install onnx` inside `--network none` for ONNX, and interpolates `{abs_path}` directly into `sh -c` Python code.
  - **Streamlit-only UI:** No REST API backend (FastAPI) or React frontend.

---

## 4. `references/visionguard`

### Folder & Entry-Point Architecture
- **Packaging:** [requirements.txt](file:///c:/trust%20wrothy/references/visionguard/requirements.txt), [api/requirements.txt](file:///c:/trust%20wrothy/references/visionguard/api/requirements.txt), [vercel.json](file:///c:/trust%20wrothy/references/visionguard/vercel.json), `configs/default_config.yaml`.
- **Backend & Frontend:**
  - [visionguard/api/app.py](file:///c:/trust%20wrothy/references/visionguard/visionguard/api/app.py) (1,072 lines, FastAPI) & [api/index.py](file:///c:/trust%20wrothy/references/visionguard/api/index.py) (serverless Vercel adapter).
  - [frontend/src/](file:///c:/trust%20wrothy/references/visionguard/frontend/src/App.tsx) (React + Vite + TypeScript; prebuilt into `web/`).
  - [visionguard/engine.py](file:///c:/trust%20wrothy/references/visionguard/visionguard/engine.py): `VisionGuardEngine` orchestrating 6 modules.
- **Core Modules (`visionguard/`):**
  - `embedders/`: `mobilenet.py` (default), `dinov3.py` (stub returning `UNAVAILABLE`), `siglip.py`, `ensemble.py`, `registry.py`.
  - `modules/data_sentinel/`: `parser.py` (COCO/YOLO/ImageFolder/ZIP), `detectors.py` (`DuplicateDetector`, `LabelAnomalyDetector`, `OODDetector`, `TriggerPatternDetector`), `auditor.py`.
  - `modules/model_auditor/`: `loader.py`, `blackbox.py` (20-image golden battery + checkerboard sweep), `whitebox.py` (weight SHA-256, graph hash, 4-sigma outlier, NaN/Inf, activation probe), `auditor.py`.
  - `modules/provenance/`: `chain.py`, `sidecar.py` (C2PA-inspired JSON sidecar), `spotcheck.py`, `watermark.py` (visible badge + blue-channel LSB).
  - `modules/shift/`: `metrics.py` (PSI, Wasserstein, brightness/contrast/sharpness/color), `diagnostician.py`.
  - `modules/blast_radius/`: `tracer.py` (directed lineage DAG `Contributor -> Batch -> Dataset -> Model -> Inference` + Mermaid export).
  - `modules/governance/`: `passport.py` (Ed25519-signed `TrustPassport`), `html_report.py`, `logger.py`, `json_schema.py`.
  - `modules/red_team/`: `simulator.py`, `benchmark.py`.

### Strengths, Gaps, and Deceptive / Incomplete Modules
- **Strengths:** Unified Ed25519-signed `TrustPassport`, `BlastRadiusGraph` lineage DAG + Mermaid export, real `upload/image`, `upload/dataset`, `upload/model`, `shift/diagnose` endpoints, exact SHA-256 + pHash + cosine duplicate checks, PSI + Wasserstein shift metrics, and `mobilenet_v3_small.onnx` (318 KB) bundled.
- **Critical Gaps:**
  - **Mocked/Hardcoded API endpoints:** `/api/shift/metrics` fabricates smooth Gaussian bell curves (`_gen_hist`) and hardcodes `psi=0.270`, `wasserstein=0.015`; `/api/model/audit` calls `model_auditor.audit()` and then returns hardcoded stats (`golden_battery: 20/20`, `weights_mean: 0.0012`, `mean_activation: 0.452`); `/api/audit` silently falls back to `demo_assets["poisoned_dataset"]` on exception!
  - **Frontend Fixture Fallback:** `frontend/src/api/client.ts` silently swallows backend failures on `verifyPassport`, `auditAssets`, and `ingest`, returning fake client-side fixtures (where `verifyPassport` only checks `signer_public_key_hex === fx.MASTER_PUBKEY && signature_hex.length === 128` without Ed25519 verification!).
  - **Incomplete Provenance Binding:** `InferenceChain.append_record` computes `record_hash` WITHOUT hashing `preprocessing_config` or `inference_config`! Modifying either config post-signing goes undetected. `ChainVerifier` also lacks nonce reuse tracking and timestamp regression checks.
  - **Unsafe `torch.load(..., weights_only=False)`** in `model_auditor/loader.py:92`.
  - **Zip-Slip Prefix Bypass** in `parser.py:157` (`startswith` without path separator / `is_relative_to`).
  - **Network Download Attempt:** `mobilenet.py:42` and `app.py:70` call `MobileNet_V3_Small_Weights.DEFAULT`, attempting PyTorch Hub download if uncached.
  - **No Database:** State (`_registered_custody_assets`, `blast_graph`) is in-memory and lost on restart; `DINOv3Embedder` is a stub (`NotImplementedError`).

---

## 5. `references/trustlayer`

### Folder & Entry-Point Architecture
- **Packaging:** [backend/requirements.txt](file:///c:/trust%20wrothy/references/trustlayer/backend/requirements.txt), [docker-compose.yml](file:///c:/trust%20wrothy/references/trustlayer/docker-compose.yml), [Dockerfile.backend](file:///c:/trust%20wrothy/references/trustlayer/Dockerfile.backend), [Dockerfile.frontend](file:///c:/trust%20wrothy/references/trustlayer/Dockerfile.frontend), [nginx.conf](file:///c:/trust%20wrothy/references/trustlayer/nginx.conf).
- **Backend & Frontend:**
  - [backend/app/main.py](file:///c:/trust%20wrothy/references/trustlayer/backend/app/main.py) + 10 modular route files (`routes_health`, `routes_inference`, `routes_verify`, `routes_demo`, `routes_ledger`, `routes_datasets`, `routes_models`, `routes_shift`, `routes_findings`, `routes_report`).
  - `frontend/src/`: React + TypeScript + Vite 4-page UI (`Dashboard`, `IntegrityAnalysis`, `InferenceVerify`, `AuditReport`).
- **Core Services (`backend/app/`):**
  - `core/`: `canonical.py` (deterministic JSON with 6-decimal rounding), `crypto.py` (Ed25519 key manager, **pinned root key verification** `verify_canonical_with_trusted_key`), `config.py`.
  - `db/database.py`: SQLite schema (`receipt_nonces`, `ledger_blocks` with `BEFORE UPDATE`/`BEFORE DELETE` abort triggers, `models_registry`, `datasets`, `findings`).
  - `services/`: `provenance.py`, `ledger.py`, `model_runner.py` (ONNX Runtime CPU-only, pinned `trusted_model.sha256`, session cache invalidation on SHA change, 20-image fingerprint, 4-corner x 3-pattern x 50-image trigger probe), `data_integrity.py` (264-dim grayscale+RGB+COM features, k-NN, dHash + MAE, L2 OOD), `shift_detector.py` (Z-score + color histogram + feature distance), `report_gen.py`.

### Strengths, Gaps, and Security Issues
- **Strengths:** Best-in-class cryptographic inference provenance & SQLite persistence: pinned root public key verification (rejects embedded untrusted keys), stateful SQLite `receipt_nonces` table (`ISSUED` -> `AUTHENTICATED`), SQLite append-only triggers on `ledger_blocks`, ONNX-only safe model execution (no pickle/`torch.load`), pinned model SHA-256 (`trusted_model.sha256`) with SHA-keyed session cache invalidation, and clean 14-package dependency footprint.
- **Gaps & Weaknesses:**
  - **Zip Slip & Path Traversal** in [routes_datasets.py](file:///c:/trust%20wrothy/references/trustlayer/backend/app/api/routes_datasets.py#L55-L61) (`dest_dir / file.filename` and `zip_ref.extractall(dest_dir)` without path validation, plus unvalidated `txt_dir` in `/datasets/ingest/yolo`).
  - **Unrestricted Model Upload Extension** in `routes_models.py` (does not check `.onnx` before passing to `ModelRunner`).
  - **Naive Data Integrity Features & Scale:** `extract_features()` uses a 16x16 grayscale thumbnail + mean/std RGB + center of mass (264 dims) rather than deep semantic embeddings; no spectral signatures, no activation clustering, no exact SHA-256 duplicate check (uses dHash + MAE < 0.012), no batch-level risk aggregation.
  - **Limited Model Scope:** ONNX-only; no PyTorch/TorchScript, no white-box parameter inspection, no Neural Cleanse/STRIP, trigger probe relies on `scripts/make_demo_data.py::apply_trigger` and 50 synthetic probe images.
  - **Basic Shift Detection:** Uses Z-scores on batch means and histogram cosine distance (no KS test, no Wasserstein, no MMD, no PSI, no Energy-OOD).
  - **Missing `LICENSE` file:** `README.md` shows an MIT badge linking to `LICENSE`, which does not exist in the repository.
  - **Private key permissions:** `crypto.py` writes `ed25519_private.key` without `os.chmod(0o600)`.
