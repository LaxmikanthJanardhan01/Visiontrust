# Reuse and License Audit

## 1. Repository License Verification

**Critical Legal Finding:** None of the five repositories contain a `LICENSE`, `COPYING`, or `NOTICE` file on disk (`Get-ChildItem` scan across all 5 repositories returned 0 license/notice files).

| Repository | `LICENSE` File on Disk? | License Mentions in `README.md` / `pyproject.toml` / Headers | Third-Party Notices? | Legal Reuse Status |
| :--- | :---: | :--- | :---: | :--- |
| **`cvassure`** | **NO** | None in `pyproject.toml` or `README.md` | None | **UNLICENSED (All Rights Reserved by default)** — cannot copy code verbatim without explicit author permission/license. |
| **`sih-prototype`** | **NO** | None in `README.md` | None | **UNLICENSED** — inspect for design patterns; re-implement independently. |
| **`cipherlens`** | **NO** | None in `pyproject.toml` or `README.md` | None | **UNLICENSED** — re-implement algorithms independently. |
| **`visionguard`** | **NO** | `README.md` footer says "Built for the Smart India Hackathon (SIH 2026)" (no OSI license) | None | **UNLICENSED** — re-implement algorithms independently. |
| **`trustlayer`** | **NO** | `README.md` displays `[![License: MIT](...)](LICENSE)` badge, but `LICENSE` file is **missing** | None | **AMBIGUOUS / UNVERIFIED MIT** — missing `LICENSE` file prevents relying on MIT grant without confirmation. |

> [!CAUTION]
> **Compliance Rule for VISIONTRUST:** Do **not** copy-paste source files from unlicensed repositories. Use these audited repositories strictly as architectural and algorithmic references, and **independently implement** VISIONTRUST's clean-room codebase under an explicit license (e.g., Apache-2.0 or MIT) with proper third-party notices for external dependencies.

---

## 2. Third-Party Libraries, Model Weights, and Dataset Licenses

### 2.1 Core Python & ML Libraries (Verified in `requirements.txt` / `pyproject.toml`)
| Dependency | Typical Upstream License | Used By | Offline / CPU Notes |
| :--- | :--- | :--- | :--- |
| `fastapi`, `uvicorn`, `pydantic` | MIT | `sih-prototype`, `visionguard`, `trustlayer` | Pure CPU, lightweight REST + OpenAPI. |
| `flask`, `jinja2` | BSD-3-Clause | `cvassure` | Lightweight, synchronous unless wrapped. |
| `streamlit` | Apache-2.0 | `cipherlens` | Poor fit for custom multi-role dashboards or API-first architectures. |
| `numpy`, `scipy`, `scikit-learn` | BSD-3-Clause | All 5 repos | Essential CPU statistical/ML primitives. |
| `pillow` | HPND (MIT-style) | All 5 repos | Image I/O, hashing, photometric stats. |
| `opencv-python-headless` | Apache-2.0 | `sih-prototype`, `cipherlens`, `visionguard` | Fast image transforms & Laplacian/blur checks (optional if Pillow+SciPy suffice). |
| `ImageHash` | BSD-2-Clause | `cvassure`, `cipherlens` | Perceptual hashing (pHash/dHash). |
| `cryptography` | Apache-2.0 / BSD-3-Clause | `cvassure`, `cipherlens`, `visionguard`, `trustlayer` | Ed25519 signing/verification (`cryptography.hazmat`). |
| `onnx`, `onnxruntime` | Apache-2.0 / MIT | All 5 repos | Safe, pickle-free CPU inference runtime (`CPUExecutionProvider`). |
| `torch`, `torchvision` | BSD-3-Clause | `cvassure`, `sih-prototype`, `cipherlens`, `visionguard` | Heavy (~200MB–2GB); pickle deserialization hazard unless `weights_only=True` or TorchScript/ONNX. |
| `adversarial-robustness-toolbox` | MIT | `cipherlens` (listed in `requirements.txt`, unused in core code!) | Unnecessary bloat unless actively invoked. |
| `pyarrow` | Apache-2.0 | `cipherlens` | Optional for massive JSONL logs; overkill for moderate batches. |
| `matplotlib` | PSF-based | `cvassure` | Heavy if only needed for static heatmaps; frontend charts + SVG/PNG heatmaps via Pillow/React are lighter. |

### 2.2 Frontend Libraries (Verified in `package.json`)
- `react`, `react-dom` (MIT), `typescript` (Apache-2.0), `vite` (MIT), `tailwindcss` (MIT), `lucide-react` (ISC), `recharts` (MIT, in `sih-prototype`). All OSI-permissive and compatible with offline bundling via `vite build`.

### 2.3 Bundled Pretrained Weights & Datasets
| Asset | Repo & Path | Provenance / License Risk |
| :--- | :--- | :--- |
| `encoder_resnet18.pt` (44.8 MB) | `cvassure/cvassure/assets/encoder_resnet18.pt` | TorchScript ImageNet-1k ResNet-18 (torchvision BSD-3-Clause weights; ImageNet dataset non-commercial terms apply to raw dataset, weights widely redistributed via PyTorch). For VISIONTRUST, **export ResNet-18 / MobileNetV3-Small to ONNX** locally to eliminate PyTorch runtime dependency for embeddings! |
| `resnet18.pt` (46.8 MB) | `cipherlens/models_cache/backbone/resnet18.pt` | Standard torchvision ResNet-18 `state_dict`. |
| `mobilenet_v3_small.onnx` (318 KB) | `visionguard/mobilenet_v3_small.onnx` | Compact ONNX MobileNetV3-Small (check external `.onnx.data` sidecar `mobilenet_v3_small.onnx.data`!). |
| `resnet50_clean.onnx` (242 KB + `.data`) | `cipherlens/data/samples/resnet50_clean.onnx` | Sample ONNX artifact. |
| `VisDrone2019-DET` annotations | `sih-prototype/data/.temp_ref/` | VisDrone dataset is **academic / non-commercial research use** (AISKYEYE). Do **not** bundle VisDrone assets into a commercial or MoD deployment without explicit dataset clearance; use synthetic or permissively licensed COCO/custom test fixtures. |
| `real_coco_detection` | `visionguard/real_assets/benchmark/real_coco_detection/` | COCO annotations are CC-BY-4.0 (images under Flickr terms of use). |
| `SYNTH-10` / synthetic shapes | `cvassure/datasets/synth.py`, `trustlayer/backend/scripts/make_demo_data.py` | Clean-room procedural generators — zero external dataset licensing restrictions. |

---

## 3. Module-by-Module Reuse Feasibility Matrix

| Capability Domain | Best Reference Pattern | Reuse Strategy for VISIONTRUST | Why |
| :--- | :--- | :--- | :--- |
| **Canonical JSON & Hashing** | `cvassure/core/hashing.py` + `trustlayer/core/canonical.py` | **Re-implement** combining `_stabilise` (`-0.0`, `NaN`/`Inf`, 17-sig-fig float/6-dec rounding) + RFC 8785 sorted compact JSON | Deterministic across platforms and immune to float/key-order drift. |
| **Ed25519 + Pinned Trust Anchor** | `trustlayer/core/crypto.py` + `cvassure/provenance/custody.py` | **Re-implement** pinned root public key verification + multi-org keyring for custody handoffs | Eliminates `cipherlens`'s untrusted-key flaw and `sih-prototype`'s hardcoded HMAC key. |
| **Stateful Replay & Hash-Chained Ledger** | `trustlayer/db/database.py` + `cipherlens/provenance/merkle.py` | **Re-implement** SQLite `receipt_nonces` + `ledger_blocks` (with `BEFORE UPDATE`/`DELETE` triggers) + `MerkleTree` inclusion proofs + signed checkpoint export | Provides persistent cross-restart replay protection and O(log N) Merkle verification without fake Fabric claims. |
| **Access-Tier Contract & Honest Degradation** | `cvassure/ingest/models.py` (`ModelHandle` tiers 0/1/2) + `core/schemas.py` (`Finding.unavailable`) | **Re-implement** `ModelHandle` abstraction + explicit `tier` gating + plain-English `Finding` with `confidence` & `limitations` | Prevents crashes and fabricated numbers when only black-box/ONNX access is available. |
| **Data Integrity Detectors** | `visionguard` (`DuplicateDetector`, `LabelAnomalyDetector`) + `cvassure` (`OODDetector`, `TriggerFrequencyDetector`, `SpectralSignatureDetector`, `ContributorDetector`) + `cipherlens` (`sybil.py`) | **Synthesize & Re-implement** using ONNX MobileNetV3/ResNet18 embeddings: exact SHA-256 + multi-angle pHash/dHash + cosine dedup; kNN + centroid margin label check; robust-core Euclidean OOD; DCT/tile consistency trigger check; tier-2 SVD spectral + PCA K-means activation clustering; Beta-Binomial contributor & batch risk + Sybil burst/overlap | Covers all 15 data integrity capabilities without `sih-prototype`'s high FP rate or `trustlayer`'s weak 16x16 features. |
| **Model Integrity** | `cvassure` (`fingerprint.py`, `weight_digest.py`, `weight_stats.py`, `trigger_recon.py`) + `visionguard` (`whitebox.py`, `blackbox.py`) + `trustlayer` (`model_runner.py` SHA cache invalidation) | **Re-implement** 200-probe seeded behavioral fingerprint + golden battery + trigger probe/Neural Cleanse (PyTorch optional tier-2, derivative-free fallback for ONNX) + per-layer stats & NaN/Inf check, using `weights_only=True`/ONNX only | Avoids `weights_only=False` RCE and `cipherlens`'s fake L1 proxy. |
| **Distribution Shift** | `cvassure/detect/shift.py` + `visionguard/modules/shift/metrics.py` + `cipherlens/distribution_shift/energy_ood.py` | **Re-implement** MMD permutation test + BH-corrected KS + PSI + Wasserstein + physical factor attribution + `DRIFT` vs `SUSPICIOUS` rule + optional Energy-OOD | Combines statistical rigor (KS/Wasserstein/MMD/PSI) with human-readable attribution. |
| **Blast Radius & Governance** | `visionguard/modules/blast_radius/tracer.py` + `passport.py` + `cipherlens/governance/disposition.py` | **Re-implement** SQLite-backed Lineage DAG (`Contributor->Batch->Dataset->Model->Inference`) + weighted risk fusion (`ACCEPT`/`REVIEW`/`QUARANTINE`) + Ed25519-signed Trust Passport + self-contained HTML/JSON reports | Enables full downstream impact tracing and single-artifact offline verification. |
| **Components NOT to Reuse** | `sih-prototype/blockchain/client/fabric_client.py` (fake Fabric JSON), `cipherlens/model_integrity/neural_cleanse.py` & `strip.py` (stubs), `cipherlens/provenance/crypto.py` (unpinned pubkey), `visionguard/api/app.py` (`/api/shift/metrics`, `/api/model/audit` mocks), `cvassure/ingest/models.py:330` & `visionguard/loader.py:92` (`weights_only=False`) | **Reject completely** | Technically flawed, misleading, or critical security vulnerabilities. |
