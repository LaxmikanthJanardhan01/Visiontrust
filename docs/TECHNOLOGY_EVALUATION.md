# Technology Evaluation for VISIONTRUST

This evaluation compares architectural options against SIH26228 operational requirements: **100% offline/air-gapped execution**, **CPU efficiency**, **zero retraining for baseline assessment**, **cryptographic non-repudiation**, **low dependency complexity**, and **clean licensing**.

---

## 1. Backend Framework: FastAPI vs. Flask vs. Streamlit

| Criterion | FastAPI (Selected) | Flask (`cvassure`) | Streamlit (`cipherlens`) |
| :--- | :--- | :--- | :--- |
| **API & Schema Contracts** | Native Pydantic v2 validation + automatic OpenAPI `/docs` | Manual `request.form` / `jsonify` parsing | No REST API; tightly coupled Python UI |
| **File Uploads & Async I/O** | Native `UploadFile` streaming + async endpoints + background tasks | Synchronous WSGI by default | Single-user session state (`st.session_state`) |
| **Frontend Decoupling** | Clean REST/JSON separation for React + CLI | Possible, but weak typing | Coupled; unsuitable for multi-role API clients |
| **Reference Precedent** | `trustlayer`, `sih-prototype`, `visionguard` | `cvassure` | `cipherlens` |

**Decision:** **Select FastAPI + Uvicorn + Pydantic v2.** Rejected Flask (lacks native typed schemas/OpenAPI) and Streamlit (cannot expose REST endpoints for automated pipelines or custom React forensics UI).

---

## 2. Frontend Stack: React + TypeScript vs. Vanilla JS vs. Streamlit

| Criterion | React + TypeScript + Vite (Selected) | Vanilla JS (`cvassure`) | Streamlit (`cipherlens`) |
| :--- | :--- | :--- | :--- |
| **Type Safety & Maintainability** | Strict TypeScript contracts matching OpenAPI schemas | 1,424-line monolithic `app.js` | Fragile rerun-on-click lifecycle |
| **Forensic Visualization** | Interactive lineage graphs (Mermaid/SVG), side-by-side heatmaps, Recharts/SVG histograms | Basic DOM templates | Limited layout control |
| **Offline Bundle** | `vite build` produces static assets served directly by FastAPI or Nginx with zero CDN | Static HTML/JS | Requires live Python server for every interaction |

**Decision:** **Select React + TypeScript + Vite** (served statically by FastAPI in single-host mode or Nginx in Docker). Reject Streamlit and un-typed Vanilla JS.

---

## 3. Database: SQLite (WAL) vs. PostgreSQL vs. Flat Files

| Criterion | SQLite with WAL + Triggers (Selected) | PostgreSQL | Flat JSON/JSONL (`cvassure`, `visionguard`) |
| :--- | :--- | :--- | :--- |
| **Air-Gapped Single-Node Ops** | Zero external daemon; single `.db` file; ships in Python stdlib | Requires separate DB container/service & credentials | Zero setup, but no ACID transactions or indexing |
| **Replay & Nonce Concurrency** | Atomic `UNIQUE` / `PRIMARY KEY` constraints (`receipt_nonces`) | Strong concurrency | Race-prone; `cvassure` & `visionguard` lose cross-run state |
| **Tamper-Evident Ledger** | Supports `BEFORE UPDATE` / `BEFORE DELETE` abort triggers (`trustlayer`) | Supports triggers/permissions | Easily edited in place without DB constraints |
| **Multi-Node Scale Limit** | Single-writer lock (fine for <100 req/s edge/audit nodes) | Horizontal multi-writer | N/A |

**Decision:** **Select SQLite (WAL mode + SQLAlchemy/raw parameterized SQL + `BEFORE UPDATE`/`DELETE` ledger triggers)** for the air-gapped SIH deployment, with clean repository-pattern abstraction so PostgreSQL can be swapped in via `DATABASE_URL` for enterprise multi-node deployments.

---

## 4. Model Runtime & Embedding Backbone: ONNX Runtime vs. PyTorch

| Criterion | ONNX Runtime Primary + Optional Sandboxed PyTorch (Selected) | PyTorch-Only |
| :--- | :--- | :--- |
| **Deserialization Security** | Safe protobuf graph + `onnx.checker.check_model()` (zero pickle RCE) | `.pt`/`.pth` pickle files risk RCE unless `weights_only=True` |
| **CPU Footprint & Speed** | `onnxruntime` (~50 MB wheel) runs fast on CPU (`CPUExecutionProvider`) | `torch`+`torchvision` CPU wheel ~200 MB–800 MB |
| **Backbone Embeddings** | Bundled ONNX MobileNetV3-Small / ResNet-18 (zero PyTorch needed for Data Sentinel!) | Requires `torch` even for data-only audits |
| **White-Box Limitations** | Weights readable via `onnx` initializers; **autograd trigger reconstruction (Neural Cleanse) requires PyTorch or derivative-free fallback** | Full autograd for Tier-2 Neural Cleanse & activation hooks |

**Decision:** **Select ONNX Runtime as the mandatory core runtime** (for bundled image embedder + safe black-box/weight-level model auditing) and **isolate PyTorch (`torch.jit.load` / `weights_only=True` only) as an optional Tier-2 plugin** for TorchScript/PyTorch Neural Cleanse and forward-hook spectral signatures. Never call `torch.load(..., weights_only=False)`.

---

## 5. Cryptography: SHA-256 + Ed25519 vs. HMAC-SHA256

| Criterion | SHA-256 + Ed25519 Asymmetric Signatures (Selected) | HMAC-SHA256 (`sih-prototype`) |
| :--- | :--- | :--- |
| **Non-Repudiation** | Private key signs; any verifier with pinned **public key** verifies without ability to forge | Symmetric secret can both sign and verify; verifier can forge receipts |
| **Multi-Organization Custody** | Each contributor/lab holds its own Ed25519 keypair (`cvassure/custody.py`) | Shared secret breaks multi-party trust |
| **Performance** | ~50 microseconds per sign/verify on CPU (`cryptography`) | ~5 microseconds |

**Decision:** **Select SHA-256 + Ed25519 + RFC 8785 Canonical JSON + Pinned Root/Keyring Trust Anchors.** Reject symmetric HMAC (`sih-prototype`) and unpinned embedded keys (`cipherlens`).

---

## 6. Audit Ledger: Local Hash-Chain + Merkle Tree vs. Hyperledger Fabric

| Criterion | Local Hash-Chained SQLite + Merkle Tree + Signed Checkpoints (Selected) | Hyperledger Fabric (`sih-prototype`) |
| :--- | :--- | :--- |
| **Air-Gapped Single-Machine Feasibility** | Instant setup, zero containers required, verifiable offline | Requires Peer, Orderer, CA, CouchDB containers + MSP PKI + TypeScript chaincode |
| **Reference Reality** | Proven in `trustlayer` (hash-chain + triggers) & `cipherlens` (Merkle localization) | In `sih-prototype`, `FabricClient` was **100% simulated in local JSON** (`fabric_ledger.json`) |
| **Tamper Evidence** | Cryptographic hash-chain + Ed25519 block signatures + Merkle root checkpoints exported out-of-band | Strong multi-org consensus *only if* 3+ independent org nodes run real peers |

**Decision:** **Select Local Hash-Chained SQLite Ledger + Merkle Tree + Exportable Signed Checkpoints** as the honest, verifiable air-gapped ledger, with an optional **pluggable external anchor interface** (so a real Fabric gateway can anchor Merkle roots in multi-org production without faking a "CONNECTED" status locally).

---

## 7. Detection Architecture: Lightweight Statistical + Bundled ONNX Embeddings vs. Heavy Deep Learning

| Criterion | Bundled ONNX Backbone + Lightweight Statistical Detectors (Selected) | Heavy VLM/DINOv3/Retraining Detectors |
| :--- | :--- | :--- |
| **CPU Latency & RAM** | 512/576-dim ONNX embeddings cached by SHA-256 + NumPy/SciPy (k-NN, SVD, PCA, KS, MMD, PSI, Wasserstein, Beta-Binomial) run in seconds on 6-core CPU | DINOv3 / SigLIP2 require GBs of weights and GPU for interactive latency |
| **Zero-Retraining Compliance** | Satisfies PS 2.2.6 strictly (read-only model weights; Neural Cleanse optimizes input mask only) | Violates or slows baseline audits |
| **Explainability** | Produces exact numbers (k-NN consensus ratio, distance ratio, KS p-value, PSI, Beta credible interval) | Opaque black-box scores |

**Decision:** **Select Bundled ONNX MobileNetV3-Small / ResNet-18 Embeddings (SHA-256 cached) + Lightweight Statistical Detectors**, with explicit `COVERAGE.md` disclosure of unsupported adaptive/clean-label/subtle blended trigger classes.
