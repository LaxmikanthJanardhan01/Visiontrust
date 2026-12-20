# Security and Dependency Vulnerability Audit

This audit records verified security vulnerabilities, cryptographic weaknesses, deserialization risks, path-traversal / ZIP-Slip flaws, and network-isolation gaps found directly in source code across all five repositories.

---

## 1. Cross-Repository Security Matrix

| Security Control | `cvassure` | `sih-prototype` | `cipherlens` | `visionguard` | `trustlayer` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **ZIP Slip Protection** | **VULNERABLE** (`webapp.py:143`) | N/A (no ZIP upload) | N/A (no ZIP upload) | **PARTIAL / BYPASSABLE** (`parser.py:157` prefix check) | **VULNERABLE** (`routes_datasets.py:61`) |
| **Path Traversal Protection** | **VULNERABLE** (`_resolve_local_path` reads arbitrary host paths) | **PROTECTED** (`resolve_project_path` uses `commonpath`) | Local paths only | **VULNERABLE** (`bf.filename` joined directly in `app.py:1032`) | **VULNERABLE** (`file.filename`, `txt_dir` unvalidated) |
| **Safe Model Deserialization** | **VULNERABLE** (`torch.load(..., weights_only=False)` at `models.py:330`) | **PROTECTED** (`weights_only=True` at 4 load sites) | **PROTECTED** (`weights_only=True` + `onnx.checker`; sandbox uses `weights_only=False` in container) | **VULNERABLE** (`torch.load(..., weights_only=False)` at `loader.py:92`) | **PROTECTED** (ONNX Runtime only; no `torch.load`/pickle) |
| **Authentication & Authz** | **NONE** | **NONE** | **NONE** (local Streamlit) | **NONE** | **NONE** |
| **CORS Policy** | Same-origin Flask (no CORS header) | **WILDCARD** (`allow_origins=["*"]` + `allow_credentials=True`) | N/A (Streamlit) | **WILDCARD** (`allow_origins=["*"]` + `allow_credentials=True`) | **WILDCARD** (`allow_origins=["*"]` + `allow_credentials=True`) |
| **Key Storage & Permissions** | `priv.pem` unencrypted PKCS8, `os.chmod(0o600)` | Hardcoded `DEMO_SECRET_KEY` string in code | Ephemeral keypair in `pipeline.py` (pubkey discarded) | Ephemeral in-memory `KeyPair` | Unencrypted `ed25519_private.key` on disk without `chmod 0600` |
| **Signature Pinning** | Public key passed explicitly (`pub.pem` or keyring) | Shared HMAC secret | **BROKEN** (trusts `public_key` inside untrusted record) | Checks `expected_pubkey` in backend; **bypassed** in frontend fixture fallback | **STRONG** (strictly pins `PUBLIC_KEY_PATH` on disk) |
| **Replay Prevention** | Single-file in-memory nonce+seq check (not persistent) | File-backed class exists, but API uses **in-memory only** | **MISSING** | Sequence order only; **no nonce reuse check** | **STRONG** (persistent SQLite `receipt_nonces` table) |
| **Config Binding Integrity** | SHA-256 of preproc + inference configs signed | SHA-256 of preproc + inference configs signed | `dummy_hash_for_mvp` in `pipeline.py` | **BROKEN** (`preprocessing_config` & `inference_config` omitted from `record_hash`) | Canonical `config_sha256` bound & signed |
| **Offline / Network Isolation** | **STRONG** (`--offline-assert` blocks `socket`, bundled encoder) | Offline after Docker build (`requests` unused in core) | Offline runtime (`resnet18.pt` bundled); `sandbox.py` runs `pip install` under `--network none` | **WEAK** (`MobileNet_V3_Small_Weights.DEFAULT` triggers PyTorch Hub download if uncached) | **STRONG** (100% offline, local ONNX generation) |

---

## 2. Detailed Vulnerability Findings (with Evidence & Fixes)

### CRITICAL-01: Arbitrary Code Execution via Unsafe Pickle Deserialization (`torch.load(..., weights_only=False)`)
- **Affected Repositories & Exact Locations:**
  - `cvassure`: [cvassure/ingest/models.py:330](file:///c:/trust%20wrothy/references/cvassure/cvassure/ingest/models.py#L330) — `obj = torch.load(str(self.path), map_location="cpu", weights_only=False)`
  - `visionguard`: [visionguard/modules/model_auditor/loader.py:92](file:///c:/trust%20wrothy/references/visionguard/visionguard/modules/model_auditor/loader.py#L92) — `checkpoint = torch.load(str(self._filepath), map_location=self.device, weights_only=False)`
- **Exploitability:** Uploading a malicious `.pt`/`.pth` file containing a crafted `__reduce__` payload executes arbitrary OS commands on the audit server immediately during model loading.
- **Recommended Fix:** Never call `torch.load(..., weights_only=False)` on untrusted uploads. Require ONNX (validated via `onnx.checker.check_model`), TorchScript (`torch.jit.load`), SafeTensors (`safetensors`), or `torch.load(..., weights_only=True)` for pure tensor `state_dict`s.

### CRITICAL-02: Untrusted Public-Key Acceptance in Signature Verification (`cipherlens`)
- **Affected Location:** [cipherlens/provenance/crypto.py:180-185](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/provenance/crypto.py#L180-L185)
- **Evidence:** `verify_provenance_record()` reads `public_key_pem = record_dict.get("public_key")` directly from the record being verified.
- **Exploitability:** An attacker alters inference outputs, generates a fresh Ed25519 keypair, overwrites both `public_key` and `signature`, and passes verification with 100% success.
- **Recommended Fix:** Adopt `trustlayer`'s pattern (`verify_canonical_with_trusted_key`) — pin trusted public keys in an out-of-band keyring/registry and reject any record signed by an unregistered key.

### HIGH-01: ZIP Slip & Path Traversal on File Uploads (`cvassure`, `trustlayer`, `visionguard`)
- **Affected Locations:**
  - `cvassure`: [cvassure/webapp.py:143](file:///c:/trust%20wrothy/references/cvassure/cvassure/webapp.py#L143) (`zf.extractall(dest)` with zero path checks) and `_resolve_local_path` (reads arbitrary server paths).
  - `trustlayer`: [backend/app/api/routes_datasets.py:55-61](file:///c:/trust%20wrothy/references/trustlayer/backend/app/api/routes_datasets.py#L55-L61) (`dest_dir / file.filename` and `zip_ref.extractall(dest_dir)` without validation) and `routes_datasets.py:117` (`Path(txt_dir)` unvalidated).
  - `visionguard`: [visionguard/modules/data_sentinel/parser.py:157](file:///c:/trust%20wrothy/references/visionguard/visionguard/modules/data_sentinel/parser.py#L157) uses `str(target_path).startswith(str(extract_dir.resolve()))`, which can be bypassed by sibling directory prefix matches (e.g., `extracted_foo_evil`), and `app.py:1032` joins `bf.filename` directly without `Path(bf.filename).name`.
- **Exploitability:** Crafted ZIP entries containing `../../` or absolute paths overwrite arbitrary files on disk. None of the repositories enforce uncompressed size limits (Zip Bomb DoS) or symlink rejection.
- **Recommended Fix:** Validate every archive entry using `Path.resolve().is_relative_to(extract_dir.resolve())`, reject symlinks (`(member.external_attr >> 16) & 0o170000 == 0o120000`), enforce maximum file count, single-file size, and total extracted byte quota, and sanitize upload filenames with `Path(name).name` + UUID prefix.

### HIGH-02: Missing Inference Config Binding in `visionguard` Provenance Chain
- **Affected Location:** [visionguard/modules/provenance/chain.py:77-86](file:///c:/trust%20wrothy/references/visionguard/visionguard/modules/provenance/chain.py#L77-L86)
- **Evidence:** `compute_record_hash()` hashes `sequence_number`, `previous_record_hash`, `input_sha256`, `model_digest`, `output_digest`, `nonce`, and `timestamp`, omitting `preprocessing_config` and `inference_config`.
- **Impact:** Violates PS 2.2.3 (preprocessing/inference configuration binding); silent tampering of resize/normalization/threshold metadata is undetected.
- **Recommended Fix:** Include canonical hashes of both `preprocessing_config` and `inference_config` in the signed payload (as done in `cvassure` and `trustlayer`).

### HIGH-03: Hardcoded Default HMAC Secret & Ephemeral/Lost Signing Keys (`sih-prototype`, `cipherlens`)
- **Affected Locations:**
  - `sih-prototype`: [cv_assurance/provenance/crypto_binding.py:16](file:///c:/trust%20wrothy/references/sih-prototype/cv_assurance/provenance/crypto_binding.py#L16) (`DEMO_SECRET_KEY = "DEMO_ONLY_AIRGAPPED_HMAC_SECRET_DO_NOT_USE_IN_PROD"`).
  - `cipherlens`: [cipherlens/pipeline.py:155](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/pipeline.py#L155) generates an ephemeral Ed25519 keypair per run and discards the public key.
- **Impact:** Anyone reading `sih-prototype` source code can forge valid inference receipts; `cipherlens` pipeline reports cannot be independently verified.

### HIGH-04: Wildcard CORS with Credentials & Unauthenticated APIs (`sih-prototype`, `visionguard`, `trustlayer`)
- **Affected Locations:** `sih-prototype/app/server.py:53`, `visionguard/visionguard/api/app.py:54`, `trustlayer/backend/app/main.py:40` all configure `allow_origins=["*"]` with `allow_credentials=True` and **zero API authentication/RBAC**.
- **Recommended Fix:** Restrict CORS to explicit localhost/configured origins, disable `allow_credentials=True` when not using cookies, and add local API key / role-based auth (`admin`, `auditor`, `contributor`, `readonly`) for mutating endpoints.

### MEDIUM-01: Non-Persistent Replay State (`cvassure`, `sih-prototype` API, `visionguard`, `cipherlens`)
- Only `trustlayer` persists nonces in SQLite (`receipt_nonces`). All other repos either lack nonce checks (`cipherlens`, `visionguard`) or store them only in memory during a single verification call/server process (`cvassure`, `sih-prototype` API).

### MEDIUM-02: SQLite Ledger Local-Root Vulnerability (`trustlayer`, `cipherlens`)
- In `trustlayer` (`LedgerService.simulate_tamper`), an attacker with write access to the SQLite file can `DROP TRIGGER` or modify the file offline. However, `trustlayer`'s Ed25519 block signature + `prev_hash` chain and `cipherlens`'s Merkle root checkpoint export still detect post-hoc modification when an out-of-band root checkpoint/public key is retained.

### MEDIUM-03: Sandbox Command Injection & Broken Offline `pip install` (`cipherlens`)
- [cipherlens/ingestion/sandbox.py:46-56](file:///c:/trust%20wrothy/references/cipherlens/cipherlens/ingestion/sandbox.py#L46-L56) interpolates `abs_path` inside `sh -c "python -c \"...'{abs_path}'...\""` and runs `pip install onnx` inside `--network none`.

### MEDIUM-04: Dependency Vulnerability Notes
- `pip-audit` / `npm audit` could not be executed offline without `pip-audit` installed and with `npm.ps1` restricted, so exact CVE counts per lockfile are **NOT VERIFIED**. However, manual inspection of `sih-prototype/frontend/package.json` (`react 19.2.8`, `vite 8.3.1`), `trustlayer/backend/requirements.txt` (`fastapi >= 0.115.0`, `cryptography >= 42.0.0`, `onnxruntime >= 1.18.0`), and `cvassure/pyproject.toml` (unpinned dependencies) shows that `cvassure` and `visionguard` lack pinned lockfiles for reproducible air-gapped builds, whereas `cipherlens` (`requirements-lock.txt`) and `trustlayer` (`frontend/package-lock.json`) provide lockfiles.
