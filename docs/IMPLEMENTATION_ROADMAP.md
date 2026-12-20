# VISIONTRUST Implementation Roadmap

## Phase 1: Cryptographic Core, Safe Storage & Security Guardrails (Priority P0)
1. **Canonicalization & Keyring (`visiontrust/core/`):**
   - Implement RFC 8785-compliant canonical JSON (`_stabilise` from `cvassure` + deterministic float handling) and SHA-256 streaming file digester.
   - Implement Ed25519 keypair management with strict `0600`/ACL file permissions and **pinned public-key keyring verification** (`trustlayer` pattern).
   - Implement `--offline-assert` socket guard (`cvassure/core/offline.py`).
2. **SQLite WAL Persistence & Immutable Ledger (`visiontrust/db/`):**
   - Provision all 10 tables from `DATABASE_SCHEMA.md` including `receipt_nonces`, `ledger_blocks` with `BEFORE UPDATE`/`DELETE` triggers, `lineage_nodes`/`lineage_edges`, and `merkle_checkpoints`.
   - Implement `MerkleTree` with `MerkleProof` inclusion verification and tamper-index localization.
3. **Safe Ingestion Sandbox (`visiontrust/ingest/`):**
   - Implement Zip-Slip-proof (`is_relative_to`), symlink-banning, size-bounded ZIP extractor + COCO/YOLO/ImageFolder parsers.
   - Implement `ModelHandle` with strict `AccessTier` (`0/1/2`) gating, `onnxruntime` CPU loader (`onnx.checker`), SafeTensors/TorchScript loader, and `weights_only=True` enforcement (plus CI AST test banning `weights_only=False` and `detect/ -> attack/` imports).

## Phase 2: Data Sentinel & Contributor Risk Engine (Priority P1)
4. **Bundled ONNX Embedder (`visiontrust/embed/`):**
   - Export/bundle lightweight MobileNetV3-Small or ResNet-18 ONNX model inside `assets/models/` with SHA-256 content-addressed disk embedding cache (and `HandcraftedEncoder` fallback).
5. **Data Detectors (`visiontrust/detect/data/`):**
   - Exact SHA-256 duplicate + multi-angle pHash/dHash + cosine + SSIM confirmation.
   - Label flipping & systematic confusion matrix (k-NN coherence + LOO centroid margin).
   - Robust median-core Euclidean OOD detector.
   - Spatial DCT + 8x8 tile-MAD + batch-consistency trigger detector + 2D FFT spectral peak detector.
   - Tier-2 SVD spectral signature + PCA 2-means activation clustering.
   - Beta-Binomial contributor & batch risk aggregation + Sybil cross-contributor overlap & burst velocity.

## Phase 3: Model Auditor & Real STRIP / Neural Cleanse (Priority P1)
6. **Black-Box & White-Box Model Checks (`visiontrust/detect/model/`):**
   - Tier 0: 200-probe seeded behavioral fingerprint + 20-image golden battery + **real image-superposition STRIP** (blending candidate inputs with clean holdout images, fixing `cipherlens`'s random-noise bug) + multi-corner trigger sweep.
   - Tier 1: Canonical per-layer weight digest diff, graph hash, NaN/Inf check, >4-sigma outlier scan, final-layer kurtosis & neuron-dominance check.
   - Tier 2: Neural Cleanse mask+pattern optimization (`trigger_recon.py`) with derivative-free ONNX fallback + honest partial-budget reporting.

## Phase 4: Inference Provenance & Distribution Shift (Priority P1)
7. **End-to-End Inference Provenance (`visiontrust/provenance/`):**
   - Bind input SHA-256 + pHash, pinned model SHA-256, `preproc_config_hash`, `inference_config_hash`, output SHA-256, `seq`, `nonce`, `timestamp_utc`, `prev_receipt_hash`, Ed25519 signature.
   - Persistent replay, sequence gap/replay, and timestamp regression checks backed by SQLite `receipt_nonces`.
   - Multi-organization `CustodyChain` for dataset/model handoffs.
8. **Distribution Shift & Attribution (`visiontrust/detect/shift/`):**
   - Combine MMD permutation test + BH-corrected KS + PSI + Wasserstein + physical attribution + `DRIFT` vs `SUSPICIOUS` rule + optional Energy-OOD.

## Phase 5: Governance, Blast Radius, FastAPI & React Console (Priority P2)
9. **Governance & Reporting:**
   - Weighted-sum disposition engine (`ACCEPT`/`REVIEW`/`QUARANTINE`), SQLite-backed `BlastRadiusGraph`, Ed25519-signed `TrustPassport`, and self-contained offline HTML report.
10. **FastAPI + React/TS Console + Red-Team Benchmark Suite:**
    - Build `/api/v1/*` with RBAC, 6-page React forensics console (strictly zero mock fallbacks), Docker Compose non-root deployment, and seeded red-team benchmark suite (`SYNTH` + COCO subset).

---

## Development Complexity Estimate
- **Core Crypto, SQLite Ledger, Safe Ingestion & Data Sentinel:** Medium (2–3 weeks for 1–2 engineers).
- **Model Auditor (Real STRIP + Neural Cleanse + Tier Gate) & Shift Diagnostician:** Medium-High (2 weeks).
- **FastAPI RBAC, React Forensics UI, Blast Radius & Offline Packaging:** Medium (2 weeks).
- **Verification, Red-Team Sweeps, Calibration & Security Hardening:** 1–2 weeks.
- **Total Clean-Room MVP Effort:** ~6–8 engineering weeks (or ~2–3 weeks for a 4-person SIH team with parallel module ownership).
