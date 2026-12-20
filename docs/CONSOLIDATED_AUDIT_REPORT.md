# Consolidated Technical & Security Audit Report — SIH26228 Reference Repositories

**Methodology:** Gravitas Evidence-First Audit (Direct source-code inspection, AST syntax verification, ONNX Runtime probing, static security scanning, and execution-flow tracing).  
**Scope:** `references/cvassure`, `references/sih-prototype`, `references/cipherlens`, `references/visionguard`, `references/trustlayer`.

---

## 1. Executive Audit Summary & Gravitas Verdict

All five repositories address SIH26228 (*Trustworthy Computer Vision Integrity Assurance for Data, Models and Inference Outputs in Multi-Contributor Pipelines*), but **none is production-ready or legally reusable as-is**:

1. **No Repository Has an On-Disk License:** Zero `LICENSE` or `NOTICE` files exist across all five repositories (`trustlayer` displays an MIT badge in `README.md`, but the `LICENSE` file is absent). Code must be **re-implemented cleanly** rather than copied verbatim.
2. **Critical Security & Deserialization Vulnerabilities Exist in 4 of 5 Repos:** Unprotected ZIP extraction (Zip Slip), arbitrary file reads, `torch.load(..., weights_only=False)` RCE, unpinned Ed25519 key verification, hardcoded HMAC secrets, and zero API authentication.
3. **Several Headline Claims Fail Source-Code Verification:**
   - `sih-prototype`'s "Hyperledger Fabric" client writes to a local JSON file (`fabric_ledger.json`) with zero network/peer connection.
   - `cipherlens`'s production `neural_cleanse.py` and `strip.py` are weight-L1 and random-noise stubs; its red-team tests evaluate separate toy code in `cipherlens/redteam/`.
   - `visionguard`'s `/api/shift/metrics` and `/api/model/audit` return hardcoded Gaussian histograms and static metrics, and its frontend falls back to client-side mocks when the backend errors.

---

## 2. Consolidated Vulnerability & Integrity Findings (Sorted by Severity)

| Finding ID | Severity | Repository & Exact Evidence | Impact | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **AUD-01** | **CRITICAL** | `cvassure` ([models.py:330](file:///c:/trust%20wrothy/references/cvassure/cvassure/ingest/models.py#L330)), `visionguard` ([loader.py:92](file:///c:/trust%20wrothy/references/visionguard/visionguard/modules/model_auditor/loader.py#L92)) — `torch.load(..., weights_only=False)` | Arbitrary code execution (pickle RCE) when auditing untrusted `.pt`/`.pth` models. | Ban `weights_only=False`; use ONNX (`onnx.checker`), SafeTensors, TorchScript (`torch.jit.load`), or `weights_only=True` only. |
| **AUD-02** | **CRITICAL** | `cipherlens` ([crypto.py:180-185](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/provenance/crypto.py#L180-L185)) — `verify_provenance_record()` reads `public_key` from inside the untrusted record | Any attacker can modify outputs, generate a new keypair, replace `public_key` + `signature`, and pass verification. | Pin trusted root/actor public keys out-of-band (`trustlayer` `verify_canonical_with_trusted_key` pattern). |
| **AUD-03** | **HIGH** | `cvassure` ([webapp.py:143](file:///c:/trust%20wrothy/references/cvassure/cvassure/webapp.py#L143)), `trustlayer` ([routes_datasets.py:61](file:///c:/trust%20wrothy/references/trustlayer/backend/app/api/routes_datasets.py#L61)), `visionguard` ([parser.py:157](file:///c:/trust%20wrothy/references/visionguard/visionguard/modules/data_sentinel/parser.py#L157)) | Zip Slip arbitrary file overwrite (`extractall` without `is_relative_to`, sibling-prefix bypass, no zip-bomb/symlink checks) + path traversal on `filename` / `_resolve_local_path`. | Validate every archive member with `Path.resolve().is_relative_to()`, ban symlinks, enforce file/byte quotas, sanitize filenames. |
| **AUD-04** | **HIGH** | `sih-prototype` ([fabric_client.py](file:///c:/trust%20wrothy/references/sih-prototype/blockchain/client/fabric_client.py)) | Misleading integrity claim: reports `CONNECTED` to Hyperledger Fabric while persisting only to local JSON. | Remove simulated Fabric claims; use honest SQLite hash-chain + Merkle checkpoints (or optional real Fabric gateway). |
| **AUD-05** | **HIGH** | `cipherlens` ([neural_cleanse.py:42-93](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/model_integrity/neural_cleanse.py#L42-L93), [strip.py:20-82](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/model_integrity/strip.py#L20-L82)) | Production Neural Cleanse is an L1 weight proxy; STRIP feeds `torch.randn` noise instead of image superposition; red-team tests bypass production code. | Implement real Neural Cleanse (`cvassure` `trigger_recon.py` pattern) and real image-superposition STRIP, tested directly against production APIs. |
| **AUD-06** | **HIGH** | `sih-prototype` ([crypto_binding.py:16](file:///c:/trust%20wrothy/references/sih-prototype/cv_assurance/provenance/crypto_binding.py#L16)), `cipherlens` ([pipeline.py:155](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/pipeline.py#L155)) | Hardcoded symmetric HMAC secret `DEMO_SECRET_KEY` (`sih-prototype`); ephemeral discarded signing key + `dummy_hash_for_mvp` (`cipherlens`). | Use persistent Ed25519 keypairs with `0600`/ACL protection and real canonical config digests. |
| **AUD-07** | **HIGH** | `visionguard` ([chain.py:77-86](file:///c:/trust%20wrothy/references/visionguard/visionguard/modules/provenance/chain.py#L77-L86)) | `compute_record_hash()` omits `preprocessing_config` and `inference_config`; `ChainVerifier` omits nonce reuse checks. | Hash both config dicts into `record_hash` and enforce persistent SQLite `receipt_nonces` uniqueness. |
| **AUD-08** | **HIGH** | All 5 repos (`sih-prototype/app/server.py`, `visionguard/api/app.py`, `trustlayer/main.py`, `cvassure/webapp.py`) | Zero authentication/RBAC; FastAPI repos enable wildcard CORS (`allow_origins=["*"]`, `allow_credentials=True`). | Add Bearer API-key/RBAC middleware and explicit CORS origin allowlists. |
| **AUD-09** | **MEDIUM** | `visionguard` ([app.py:364-475](file:///c:/trust%20wrothy/references/visionguard/visionguard/api/app.py#L364-L475), [client.ts](file:///c:/trust%20wrothy/references/visionguard/frontend/src/api/client.ts)), `sih-prototype` ([server.py:518-634](file:///c:/trust%20wrothy/references/sih-prototype/app/server.py#L518-L634)) | Demo endpoints return hardcoded histograms/metrics; `visionguard` UI silently falls back to fake verification fixtures. | Remove all hardcoded telemetry and silent mock fallbacks; compute live metrics or return explicit `503`/`UNAVAILABLE`. |
| **AUD-10** | **MEDIUM** | `cvassure`, `sih-prototype`, `cipherlens`, `visionguard`, `trustlayer` | Missing `LICENSE` / `NOTICE` files across all 5 repos; `sih-prototype` includes non-commercial VisDrone data. | Author VISIONTRUST clean-room under an explicit OSI license using synthetic/permissive benchmarks. |
| **AUD-11** | **MEDIUM** | `sih-prototype` ([evaluation_metrics.json](file:///c:/trust%20wrothy/references/sih-prototype/data/ground_truth/evaluation_metrics.json)) | 81-sample benchmark exhibits 48 FPs on duplicates (precision 11.1%) and falsely flags clean `contributor_A` as `HIGH` risk (34/36). | Use `cvassure`'s multi-signal duplicate corroboration + Beta-Binomial contributor posterior. |
| **AUD-12** | **MEDIUM** | `visionguard` ([mobilenet.py:42](file:///c:/trust%20wrothy/references/visionguard/visionguard/embedders/mobilenet.py#L42)), `cipherlens` ([sandbox.py:49](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/ingestion/sandbox.py#L49)) | `MobileNet_V3_Small_Weights.DEFAULT` triggers external download on cache miss; `sandbox.py` attempts `pip install onnx` inside `--network none`. | Bundle ONNX embedder weights inside repo and enforce `--offline-assert` socket block in CI. |

---

## 3. Direct Verification Evidence Observed in Session

- **AST Syntax Check:** `cvassure` (71/71), `sih-prototype` (68/68), `cipherlens` (85/85), `visionguard` (61/61), `trustlayer` (32/32) — 0 syntax errors.
- **ONNX Runtime CPU Check (`onnxruntime 1.32.0`):** Successfully loaded and ran zero-tensor forward pass on `trustlayer` (`trusted_model.onnx`, `backdoored_model.onnx`, `substituted_model.onnx`), `visionguard` (`mobilenet_v3_small.onnx`), and `cipherlens` (`resnet50_clean.onnx`).
- **Canonical JSON Check:** Directly executed `cvassure.core.hashing.canonical_json` and `trustlayer.backend.app.core.canonical.canonical_bytes` with expected deterministic byte outputs.
- **Test Suite Execution:** `python -m unittest discover tests -v` in `visionguard` failed on all 12 test modules (`ModuleNotFoundError: pydantic, scipy, torch, fastapi`) because those dependencies are absent in the host Python environment (`pytest` is also absent). **All README benchmark numbers remain unexecuted claims from repo artifacts.**

---

## 4. Architecture Selection Summary for VISIONTRUST

- **Best Algorithms to Re-implement:** `cvassure`'s data/shift/model statistical suite (`near_duplicate`, `ood`, `label_noise`, `trigger_freq`, `spectral_signature`, `contributor` Beta-Binomial, `fingerprint`, `weight_digest`, `weight_stats`, `trigger_recon`, `shift` MMD+BH-KS, `custody`) + `cipherlens`'s `activation_clustering`, `sybil`, `energy_ood`, weighted fusion, & Merkle localization + `trustlayer`'s pinned-key Ed25519 provenance, SQLite `receipt_nonces`, and trigger-protected `ledger_blocks` + `visionguard`'s `BlastRadiusGraph`, `TrustPassport`, PSI, & Wasserstein.
- **Recommended Stack:** FastAPI + Pydantic v2 + React 19/TypeScript + SQLite WAL (with immutable triggers + Merkle checkpoints) + ONNX Runtime CPU (primary) + optional sandboxed `weights_only=True`/TorchScript Tier-2 PyTorch + SHA-256 + Ed25519.
- **Documents Generated:**
  - `docs/REPOSITORY_ANALYSIS.md`, `docs/FEATURE_COMPARISON.md`, `docs/TECHNOLOGY_EVALUATION.md`, `docs/REUSE_AND_LICENSE_AUDIT.md`, `docs/IMPLEMENTATION_VERIFICATION.md`, `docs/TEST_AND_BENCHMARK_AUDIT.md`, `docs/SECURITY_AUDIT.md`, `docs/VISIONTRUST_SYSTEM_ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_ARCHITECTURE.md`, `docs/THREAT_MODEL.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/RESEARCH_GAPS.md`, `docs/CONSOLIDATED_AUDIT_REPORT.md`.

VERDICT: FAIL -- Full unit/integration pytest and unittest suites across the five reference repositories could not execute in this environment because `pytest`, `torch`, `fastapi`, `pydantic`, `scipy`, `scikit-learn`, and `cryptography` are not installed (`visionguard` unittest discovery errored on 12/12 modules with `ModuleNotFoundError`), and the static/code audit uncovered critical security vulnerabilities (`weights_only=False` RCE, Zip Slip, unpinned Ed25519 verification, hardcoded secrets, simulated Fabric ledger, and missing licenses) requiring clean-room implementation.
