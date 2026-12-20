# VISIONTRUST Threat Model

## 1. System Scope & Protected Assets
- **Assets:** Multi-contributor CV training datasets (images + COCO/YOLO/folder annotations), enrolled & candidate CV models (`.onnx`, `.ts`, `.safetensors`, tensor `state_dict`), preprocessing/inference configurations, inference outputs & receipts, signed Trust Passports, private Ed25519 signing keys, and SQLite audit ledger.
- **Trust Boundaries:**
  1. `TB-1` Contributor Upload Boundary -> Safe Ingestion Sandbox
  2. `TB-2` Vendor Model Boundary -> Safe Deserialization & Tier Gate
  3. `TB-3` Runtime Inference Boundary -> Cryptographic Provenance & Nonce Store
  4. `TB-4` Storage & Persistence Boundary -> SQLite Ledger & Key Vault
  5. `TB-5` Operator UI / API Boundary -> AuthN/RBAC & CORS
  6. `TB-6` Air-Gapped Host Boundary -> Offline Socket Guard

---

## 2. STRIDE Threat Analysis & Controls

| ID | Threat / Attack Scenario | Target Asset | Severity | Mitigation in VISIONTRUST | Residual Risk / Honest Limitation |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **T-01** | **Arbitrary Code Execution via Pickled Model (`.pt`/`.pth`)** | Audit Server | **Critical** | Ban `weights_only=False` completely; enforce ONNX (`onnx.checker`) / SafeTensors / `torch.jit.load` / `weights_only=True`; AST CI check prevents regression. | Adversarial C++ op bugs in ONNX/TorchScript runtimes; mitigate via optional container/seccomp isolation. |
| **T-02** | **ZIP Slip / Symlink / Zip-Bomb Upload Attack** | Host Filesystem | **Critical** | Validate every member via `Path.resolve().is_relative_to()`; reject symlinks; enforce file-count & uncompressed byte caps. | Compressed image decode bombs (mitigate with `Image.MAX_IMAGE_PIXELS`). |
| **T-03** | **Dataset Poisoning (BadNets Patches, Label Flips, OOD, Duplicate Flooding, Sybil Collusion)** | Training Corpus | **High** | Multi-signal detectors: SHA-256 + multi-angle pHash + cosine dedup; kNN + centroid margin label check; robust-core Euclidean OOD; DCT/tile-MAD triggers; Tier-2 SVD spectral + PCA activation clustering; Beta-Binomial contributor/batch risk + Sybil overlap/burst. | Faint whole-image blended triggers (`~0.20 TPR` in `cvassure` baseline), adaptive WaNet warping, and clean-label attacks remain partially/unsupported and are explicitly disclosed. |
| **T-04** | **Model Substitution or Quiet Weight Editing** | Vendor Model | **Critical** | Tier-0 200-probe seeded behavioral fingerprint + golden battery + file SHA-256 vs pinned registry + Tier-1 per-layer weight digest & 4-sigma/kurtosis stats. | An attacker who fine-tunes a model to match the exact 200 fixed probes while changing behavior elsewhere could evade Tier-0 if Tier-1 weights are withheld; mitigate by rotating private probe seeds per organization. |
| **T-05** | **Trojan / Backdoor Triggered Model** | Vendor Model | **Critical** | Tier-0 real image-superposition STRIP + trigger-family sweep; Tier-2 Neural Cleanse mask reconstruction (or ONNX derivative-free search). | Object-detector bounding-box triggers and dynamic triggers are not universally detectable without retraining. |
| **T-06** | **Post-Hoc Receipt Tampering or Config Substitution** | Inference Receipt | **Critical** | Canonical RFC 8785 JSON binding input SHA-256 + pHash, model SHA-256, preproc & inference config hashes, output SHA-256, `seq`, `nonce`, `prev_receipt_hash`, signed with Ed25519. | Does not prevent host-memory compromise *before* signing occurs without HSM/TEE. |
| **T-07** | **Forged Signer Key Substitution (`cipherlens` flaw)** | Receipt / Passport | **Critical** | Verification strictly pins `actors.public_key_pem` on server/verifier; embedded untrusted public keys are rejected (`UNTRUSTED_SIGNER_KEY`). | Compromise of the pinned private key file allows valid-looking signatures until key rotation/revocation. |
| **T-08** | **Inference Replay, Reordering, or Deletion** | Inference Stream | **High** | Persistent SQLite `receipt_nonces` table (`ISSUED -> AUTHENTICATED`), unique `(stream_id, seq)`, timestamp monotonicity, and hash-chain linkage. | Requires synchronized monotonic clock on signing node for timestamp guarantees. |
| **T-09** | **Local SQLite Ledger Rewrite by Privileged Attacker** | Audit Ledger | **High** | `BEFORE UPDATE` / `BEFORE DELETE` triggers block casual SQL mutations; Ed25519 block signatures + `prev_hash` + Merkle tree detect and localize modifications; out-of-band signed Merkle checkpoints prevent silent rollback. | Root OS user who deletes both DB and local checkpoints without an external witness destroys local history. |
| **T-10** | **Unauthorized API Access / CSRF / Data Exfiltration** | API & Network | **High** | Bearer API-key RBAC, explicit CORS allowlist, and `--offline-assert` socket guard blocking outbound connections. | Localhost single-user deployments without TLS rely on host firewall isolation. |
| **T-11** | **Evasion of Environmental Shift Detection as Benign Drift** | Shift Pipeline | **Medium** | Multi-method MMD + BH-corrected KS + PSI + Wasserstein + physical attribution + explicit `DRIFT` vs `SUSPICIOUS` localisation/contributor concentration rule. | Adversarial perturbations mimicking uniform global illumination shift can appear as drift and require downstream model/provenance checks. |
