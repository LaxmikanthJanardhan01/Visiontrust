# VISIONTRUST Security Architecture

**Project:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Scope:** Threat Model, Trust Boundaries, Key Management, Input Sandboxing, and Cryptographic Integrity Controls

---

## 1. Security Design Principles

1. **Zero Untrusted Code Execution:** Uploaded archives, images, and model weights are treated strictly as untrusted binary data. Arbitrary Python pickle deserialization (`torch.load(..., weights_only=False)`, `pickle.load`, `eval`, `exec`, `subprocess` shell strings) is banned across the codebase.
2. **Pinned Cryptographic Trust:** Signature verification always resolves the signer's public key from the pinned local `actors` registry (`public_key_pem`), **never** from public keys embedded inside unverified request payloads.
3. **Fail-Closed Validation & Honest Reporting:** Unsupported access tiers, unreadable artifacts, or missing baselines return `UNAVAILABLE` / explicit error findings instead of fallback synthetic/mock results.
4. **Defense Against Silent Secret Exposure:** All secrets (private Ed25519 keys, bearer signing secret, user passwords, API keys) reside outside source control, are masked from logs, and never appear in API responses after initial issuance.

---

## 2. Trust Boundaries

| ID | Boundary | Untrusted Input | Security Controls Enforced |
| :--- | :--- | :--- | :--- |
| **TB-1** | Archive & Image Upload | `.zip`, image files, CSV manifests | Content-length streaming cap (`MAX_UPLOAD_MB`), magic-byte MIME verification, Zip-Slip (`Path.resolve().is_relative_to()`), symlink ban, file-count & decompressed size quota (Zip Bomb guard), `PIL.Image.MAX_IMAGE_PIXELS` |
| **TB-2** | Model Ingestion & Execution | `.onnx`, `.safetensors` | Format allowlist, `onnx.checker.check_model`, zero `weights_only=False`, ONNX external-data path confinement check, bounded tensor/file size limits, CPU-only `onnxruntime` session |
| **TB-3** | Inference Provenance & Replay | Inference inputs, configs, receipts | Canonical RFC 8785 JSON digest binding (`input`, `model`, `preproc`, `inference`, `output`), Ed25519 signature, persistent SQLite `receipt_nonces` + unique `(stream_id, seq)` |
| **TB-4** | Persistence & Audit Ledger | SQLite DB & blobs on disk | `PRAGMA foreign_keys=ON`, `BEFORE UPDATE`/`BEFORE DELETE` triggers on `ledger_entries`, hash chaining + Ed25519 block signatures + exportable signed `merkle_checkpoints` |
| **TB-5** | HTTP API & Authentication | REST requests from clients | PBKDF2/Argon2 user password hashes, SHA-256 API key hashes, short-lived signed session tokens, role RBAC (`deps.py`), strict CORS allowlist, security headers |
| **TB-6** | Air-Gapped Runtime Boundary | Network egress from backend | Zero outbound HTTP/CDN dependencies; optional `VISIONTRUST_OFFLINE_STRICT=true` socket block |

---

## 3. Authentication & Authorization (RBAC)

### 3.1 Identity Mechanisms
1. **Interactive User Login (`users`):**
   - Passwords hashed with per-user CSPRNG salt (`PBKDF2-HMAC-SHA256`, `>= 600,000` iterations via `hashlib.pbkdf2_hmac` / `cryptography` or `argon2-cffi` if installed, verified via `hmac.compare_digest`).
   - Issues signed HMAC-SHA256 or Ed25519 bearer access tokens using a runtime signing secret loaded from `VISIONTRUST_AUTH_SECRET` environment variable (never hardcoded; ephemeral dev secret generated only if explicitly configured for local test mode).
2. **Programmatic API Keys (`api_keys`):**
   - Generated using `secrets.token_urlsafe(32)` prefixed with `vt_live_`.
   - Only `key_prefix` and `SHA-256(full_key)` are stored in SQLite; plaintext is shown once on creation (`POST /api/v1/admin/api-keys`).

### 3.2 Role Permission Matrix

| Capability | `admin` | `auditor` | `model_authority` | `contributor` | `verifier` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Manage actors, users, API keys | Full | Read actors | — | — | — |
| Upload datasets | Yes | Yes | — | Yes | — |
| Run dataset/model/shift audits | Yes | Yes | — | — | — |
| Register models & pinned digests | Yes | — | Yes | — | — |
| Execute inference & issue receipts | Yes | Yes | — | — | Yes |
| Verify receipts, ledger & passports | Yes | Yes | — | — | Yes |
| Append custody hops | Yes | Yes | Yes | Yes | — |
| Create Merkle checkpoints / Reports | Yes | Yes | — | — | — |

---

## 4. Key Management Lifecycle (Ed25519)

1. **Generation:** Generated offline using `cryptography.hazmat.primitives.asymmetric.ed25519.Ed25519PrivateKey.generate()` and serialized to PKCS#8 PEM (`0600` POSIX permissions / restricted OS ACLs) in `VISIONTRUST_SECRETS_DIR`.
2. **Storage:** Private key never enters SQLite or `.env.example` or API responses. Public key SPKI PEM and its lowercase hex `public_key_sha256` fingerprint are persisted in `actors`.
3. **Rotation & Revocation:** Admins enroll a new actor key pair or new `actor_id` version and mark old keys `REVOKED` (`actors.status = 'REVOKED'`). Past receipts verified historically remain inspectable alongside key status, while new signatures from `REVOKED` keys are rejected (`SIGNER_KEY_REVOKED`).
4. **Verification Rule:** `crypto.verify_ed25519_pinned()` **always** looks up `actors.public_key_pem` by `signer_actor_id` (and validates fingerprint match) before signature verification.

---

## 5. Upload, Archive & Model Sanitization Rules

1. **ZIP Archive Validation (`security/sandbox.py`):**
   - Reject files exceeding `MAX_UPLOAD_MB` (default `250 MB`).
   - Inspect `zipfile.ZipInfo` entries *before* extracting a single byte:
     - Reject symlinks (`(info.external_attr >> 16) & 0o170000 == 0o120000`).
     - Reject absolute paths, drive letters (`:`), and `..` segments; enforce `(dest_root / normalized_name).resolve().is_relative_to(dest_root.resolve())`.
     - Enforce max member count (`MAX_EXTRACT_FILES = 10000`), max single uncompressed file (`MAX_SINGLE_FILE_MB = 64`), total uncompressed quota (`MAX_EXTRACT_BYTES = 1 GB`), and compression ratio guard (`<= 100:1`).
   - Extract only allowlisted image extensions (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`, `.tif`, `.tiff`) and metadata extensions (`.json`, `.txt`, `.csv`, `.yaml`). Executable scripts (`.py`, `.sh`, `.bat`, `.exe`, `.dll`, `.so`, `.pkl`) are rejected or stripped and logged.
2. **Image Validation:** Set `Image.MAX_IMAGE_PIXELS = 25_000_000`; call `Image.verify()` before decoding pixels.
3. **ONNX External Data Safety:** When loading `.onnx` models, check all external tensor `location` attributes in `ModelProto` and reject any `..`, symlink, or path escaping the confined model staging directory (preventing arbitrary file read via crafted ONNX `external_data` pointers!).

---

## 6. Cryptographic & Ledger Honest Trust Boundaries

| Guarantee | What VISIONTRUST Proves | What VISIONTRUST Cannot Prove Alone |
| :--- | :--- | :--- |
| **Model SHA-256 Match** | Uploaded artifact bit-exact matches a registered reference digest (`file_sha256 == pinned_trusted_sha256`). | Does **not** prove the upstream weights are free of stealth backdoors unless verified clean independently. |
| **Inference Receipt (Ed25519)** | Specific node key signed canonical hash of recorded input, model digest, configs, output, sequence, and nonce; prevents silent post-signing alteration or nonce replay. | Does **not** guarantee semantic prediction accuracy or protect against root compromise *prior* to signing without HSM/TEE. |
| **SQLite Append-Only Ledger** | Database triggers block standard SQL `UPDATE`/`DELETE`; hash links and block signatures detect tampering and isolate the first corrupted `block_index`. | Against an administrator with raw OS write access to the SQLite file *and* control over the signing key, local storage is **not** immutable unless signed `merkle_checkpoints` were exported out-of-band beforehand. |
