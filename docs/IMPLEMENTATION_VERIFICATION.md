# Implementation Verification — Execution Flows, Claims vs Reality

This document traces actual execution paths (`Input -> API/CLI -> Service -> Algorithm -> Database -> Report/UI`) across all five repositories and identifies placeholders, hardcoded values, misleading claims, and verified implementations.

---

## 1. Execution Flow Trace by Repository

### 1.1 `cvassure`
```
CLI (cvassure/cli.py) / Flask UI (cvassure/webapp.py + web/app.js)
  └─> load_dataset (ingest/dataset.py -> coco.py / yolo.py / folder.py)
  └─> load_model (ingest/models.py -> OnnxModel / TorchScriptModel / BlackBoxModel)
  └─> AuditContext (with bundled ResNet-18 or HandcraftedEncoder + EmbeddingStore cache)
  └─> data_suite.run_all -> [near_duplicate, ood, label_noise, trigger_freq, spectral_signature]
  └─> ShiftDetector.run -> permutation MMD + BH-corrected KS + physical attribution
  └─> model_suite.run_all -> [fingerprint, weight_digest, weight_stats, trigger_recon]
  └─> ContributorDetector.aggregate(dimension="contributor_id" & "batch_id") -> Beta-Binomial posterior
  └─> verify_log (provenance/verify.py) / verify_custody_chain (provenance/custody.py)
  └─> AuditLog.record_run -> results/<run>/audit_log.jsonl (hash-chained)
  └─> report_html.write -> self-contained HTML + assurance_record.json + findings.jsonl
```

| Verification Question | Observed Reality |
| :--- | :--- |
| API endpoints call real algorithms? | **YES.** `cvassure/webapp.py` invokes `data_suite.run_all`, `model_suite.run_all`, `verify_log`, and `custody.verify_custody_chain`. |
| Frontend buttons call actual APIs? | **YES.** `web/app.js` uses `apiGet`/`apiPostForm` against `/api/data/runs`, `/api/model/runs`, `/api/receipts/runs`, `/api/custody/*`, `/api/reports/*`. |
| Results computed or hardcoded? | **Computed.** Thresholds are documented; one subtle caveat: `build_coverage()` reads `results/sweep_raw.jsonl` if present, which is not committed in the repo. |
| Database records persistent? | **No database.** Uses per-run directories on disk under `results/web_runs/`. |
| Cryptographic signatures verified? | **YES.** Ed25519 verification in `provenance/verify.py` (`receipts`) and `provenance/custody.py` (`custody`). |
| Replay protection persistent? | **NO.** `verify_log()` checks `seen_nonces` and `seen_seqs` only within a single JSONL log file in memory; no cross-run nonce persistence. |
| Ledger verification detects modifications? | **YES.** `report/audit.py::verify_audit_log` verifies `prev_hash` and `seq` over `audit_log.jsonl`. |
| Offline mode without network? | **YES.** `core/offline.py::assert_offline()` monkeypatches `socket.socket`, `create_connection`, `getaddrinfo` to raise `NetworkAccessAttempted`; `encoder_resnet18.pt` (44.8 MB) is bundled. |

---

### 1.2 `sih-prototype`
```
React UI (frontend/src/services/api.ts) -> FastAPI (app/server.py)
  ├─> GET /api/benchmark/summary ─────────> reads static data/evaluation_report.json
  ├─> GET /api/model/benchmark ───────────> reads static reports/module_2_benchmark.json
  ├─> GET /api/visual_evidence/list ──────> returns HARDCODED panel metrics (app/server.py:568-634)
  ├─> POST /api/audit/verify (no body) ───> generates HARDCODED representative 6-event chain
  ├─> POST /api/run_assurance ────────────> AssuranceEngine.run_full_assurance() [REAL]
  ├─> POST /api/model/whitebox & /hash ───> WhiteBoxAnalyzer / ModelHasher [REAL]
  ├─> POST /api/inference/verify_record ──> CryptographicProvenanceEngine (HMAC-SHA256) [REAL]
  ├─> POST /api/shift/analyze ────────────> DistributionShiftDetector [REAL]
  └─> /api/blockchain/* ──────────────────> FabricClient -> writes blockchain/data/fabric_ledger.json [SIMULATED]
```

| Verification Question | Observed Reality |
| :--- | :--- |
| API endpoints call real algorithms? | **MIXED.** `/api/run_assurance`, `/api/model/whitebox`, `/api/model/hash`, `/api/inference/*`, `/api/shift/analyze` run real code. `/api/visual_evidence/list`, `/api/audit/verify` (default), `/api/benchmark/summary`, `/api/model/benchmark` serve static/hardcoded JSON. |
| Blockchain genuinely submits Fabric txs? | **NO (MISLEADING CLAIM).** `blockchain/client/fabric_client.py` never opens a network/gRPC connection to `localhost:7051` or Hyperledger Fabric peers. `get_status()` hardcodes `"status": "CONNECTED"` while reading/writing local JSON `blockchain/data/fabric_ledger.json`. |
| Cryptographic signatures verified? | **HMAC-SHA256 only** (`crypto_binding.py`), defaulting to hardcoded `DEMO_SECRET_KEY = "DEMO_ONLY_AIRGAPPED_HMAC_SECRET_DO_NOT_USE_IN_PROD"`. No asymmetric Ed25519 signatures. |
| Replay protection persistent? | **NO in API.** `app/server.py:90` initializes `ReplayProtectionRegistry()` with `registry_file=None` (in-memory only, lost on restart), even though `ReplayProtectionRegistry` supports `registry_file`. |
| Benchmark consistency? | **CONFLICTING.** `data/evaluation_report.json` (64 samples) reports 100% precision on duplicates and blended watermarks, whereas `data/ground_truth/evaluation_metrics.json` (81 samples) records 48 FPs on duplicates (precision 11.1%, F1 0.1935) and falsely flags clean `contributor_A` as `HIGH` risk (34/36 flagged). |

---

### 1.3 `cipherlens`
```
Streamlit UI (cipherlens/ui/pages/*.py) OR cipherlens/pipeline.py::run_pipeline()
  ├─> Ingestion: coco_loader / yolo_loader / inference_log_loader / model_loader (weights_only=True)
  ├─> Data Integrity: backbone.py (resnet18.pt) -> spectral_signature + activation_clustering + label_consistency + dedup + sybil
  ├─> Model Integrity: access_tier -> neural_cleanse (WEIGHT L1 PROXY) + strip (RANDOM NOISE) + weight_checks
  ├─> Distribution Shift: energy_ood + ks_test + mmd
  ├─> Provenance: crypto.py (Ed25519) + ledger.py (SQLite ledger_entries) + merkle.py
  └─> Governance: disposition.py (weighted sum) -> report_builder.py (jsonschema)
```

| Verification Question | Observed Reality |
| :--- | :--- |
| Neural Cleanse actually reconstructs triggers? | **NO (PROXY ONLY).** `cipherlens/model_integrity/neural_cleanse.py::reconstruct_triggers()` states *"performs a simplified analysis of the model's last layer weights as a proxy"*: it computes `1000.0 / L1(last_layer.weight)` with zero optimization steps. Real optimization exists only in `redteam/build_trojan_model.py` for a toy `SyntheticClassifier`. |
| STRIP actually runs image superposition? | **NO (RANDOM NOISE ONLY).** `cipherlens/model_integrity/strip.py::run_strip_battery()` feeds `torch.randn(1, 3, 224, 224)` without blending any test image, so standard trigger backdoors will not activate. |
| Cryptographic verification authenticates signer? | **NO (CRITICAL FLAW).** `crypto.py::verify_provenance_record()` extracts `public_key` from inside the untrusted record itself! An attacker can alter fields, re-sign with their own key, replace `public_key`, and pass verification. |
| `pipeline.py` properly binds config and key? | **NO.** Sets `"config_hash": "dummy_hash_for_mvp"` and calls `generate_keypair()` ephemerally, discarding the public key. |
| Ledger verification detects modifications? | **YES.** `ProvenanceLedger.verify_integrity()` hashes `payload_json` and compares against `payload_hash`, returning exact corrupted row IDs; `MerkleTree.localize_tampering()` pinpoints modified indices. |
| Replay protection exists? | **MISSING.** No nonce registry or sequence-number enforcement on inference logs. |

---

### 1.4 `visionguard`
```
React UI (frontend/src/api/client.ts -> fixtures fallback!) -> FastAPI (visionguard/api/app.py)
  ├─> POST /api/ingest ───────────> SHA-256 check + PIL/Laplacian/MobileNetV3 + corner std>85 check
  ├─> POST /api/upload/dataset ───> DatasetParser.parse_zip -> VisionGuardEngine.run_full_audit()
  ├─> POST /api/upload/model ─────> ModelAuditor.audit() + TrustPassport
  ├─> POST /api/shift/diagnose ───> ShiftDiagnostician (PSI + Wasserstein + embedding drift)
  ├─> GET /api/shift/metrics ─────> calls ShiftDiagnostician THEN returns FAKE Gaussian histograms + hardcoded 0.270/0.015
  ├─> GET /api/model/audit ───────> calls ModelAuditor THEN returns HARDCODED battery/weight stats
  └─> POST /api/audit ────────────> falls back to demo_assets["poisoned_dataset"] if custody audit fails
```

| Verification Question | Observed Reality |
| :--- | :--- |
| Frontend calls real backend or mocks? | **FALLS BACK TO MOCKS.** `frontend/src/api/client.ts` wraps `/api/passport/verify`, `/api/audit`, `/api/ingest` in `try/catch` that silently returns `fx.*` mock responses if the backend errors. In fixture mode, `verifyPassport` only checks `signer_public_key_hex === fx.MASTER_PUBKEY && signature_hex.length === 128`! |
| Results computed or hardcoded? | **MIXED.** Upload endpoints (`/api/upload/*`, `/api/shift/diagnose`) and CLI `run_full_audit` compute real metrics. Demo endpoints (`/api/shift/metrics`, `/api/model/audit`) return hardcoded histograms and hardcoded model numbers. |
| Provenance binds config & prevents replay? | **PARTIAL / BROKEN.** `InferenceChain` does NOT include `preprocessing_config` or `inference_config` in `compute_record_hash()`; `ChainVerifier` does not track nonce reuse or timestamp regression. |
| Embedders real or stubbed? | `MobileNetV3Embedder` is real (though tries `MobileNet_V3_Small_Weights.DEFAULT` download on cache miss before falling back to Kaiming random init!). `DINOv3Embedder` raises `NotImplementedError` / reports `UNAVAILABLE`. |
| Database records persistent? | **NO database.** `_registered_custody_assets` and `BlastRadiusGraph` are in-memory; `runs/` stores JSON/HTML files. |

---

### 1.5 `trustlayer`
```
React UI (frontend/src/api/client.ts) -> FastAPI (backend/app/main.py)
  ├─> POST /api/infer ───────────> ModelRunner (ONNX Runtime) -> ProvenanceService.create_inference_receipt()
  │                                  -> inserts nonce into SQLite receipt_nonces + appends ledger_blocks
  ├─> POST /api/verify ──────────> ProvenanceService.verify_provenance()
  │                                  -> checks input/model/config/output SHA-256 + PINNED root pubkey + SQLite nonce + chain anchor
  ├─> POST /api/demo/tamper ─────> generates real receipt, mutates input/model/output/config/replay/ledger, runs real verifier
  ├─> POST /api/datasets/upload ─> DataIntegrityService.analyze_dataset() -> writes findings to SQLite
  ├─> POST /api/models/upload ───> ModelRunner.evaluate_model_integrity() -> writes models_registry to SQLite
  ├─> POST /api/shift/* ─────────> ShiftDetector.analyze_batch()
  └─> GET /api/report/* ─────────> ReportGenerator (JSON + printable HTML)
```

| Verification Question | Observed Reality |
| :--- | :--- |
| API endpoints call real algorithms? | **YES.** Every route calls real service implementations; even `/api/demo/tamper` executes real receipt generation, mutation, and verification. |
| Database records persistent? | **YES.** SQLite (`backend/data/trustlayer.db`) persists `receipt_nonces`, `ledger_blocks`, `models_registry`, `datasets`, `findings`. |
| Cryptographic signatures verified? | **YES (PINNED).** `verify_canonical_with_trusted_key()` loads `PUBLIC_KEY_PATH` from disk and rejects receipts carrying a different `public_key` or `signer_key_id`. |
| Replay protection persistent? | **YES.** `receipt_nonces` table transitions `ISSUED -> AUTHENTICATED` and increments `verification_count` in SQLite. |
| Ledger verification detects tampering? | **YES.** `BEFORE UPDATE` / `BEFORE DELETE` SQLite triggers block normal mutation; `LedgerService.verify_ledger()` recomputes hashes and Ed25519 signatures block-by-block and reports `first_bad_block`. |
| Offline mode without network? | **YES.** Zero network dependencies at runtime; ONNX models and synthetic datasets are generated locally. |
