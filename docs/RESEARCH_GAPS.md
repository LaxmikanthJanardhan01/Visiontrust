# Research Gaps Across All Five Reference Repositories

This document identifies capabilities that are **missing, broken, or scientifically incomplete across all five audited repositories**, forming the priority engineering backlog for VISIONTRUST.

---

## 1. Security & Access Control Gaps (Universal)
1. **Zero Authentication / Authorization (Missing in 5/5):** None of the repositories implement user/service authentication, API keys, or RBAC (`Contributor`, `Model Authority`, `Auditor`, `Admin`). Any client reaching the backend can trigger audits, tamper demos, or reset state.
2. **Unsafe Archive & Upload Handling (Broken in 4/4 uploaders):**
   - `cvassure` and `trustlayer` have direct Zip Slip (`extractall` without path validation).
   - `visionguard` has a sibling-prefix bypass (`startswith`) and joins unsanitized `bf.filename` in `/api/shift/diagnose`.
   - **None** of the five repositories enforce Zip Bomb limits (max file count, max uncompressed size, compression ratio limits) or reject symlinks inside ZIP archives.
3. **Unsafe PyTorch Pickle Loading (`cvassure`, `visionguard`):** Both execute `torch.load(..., weights_only=False)`, exposing the host to arbitrary code execution on untrusted `.pt`/`.pth` models.
4. **Unencrypted Private Keys on Disk (`cvassure`, `trustlayer`):** Private keys are stored in plaintext PEM without passphrase protection, OS ACL hardening (Windows), or hardware/KMS abstraction.

---

## 2. Algorithmic & ML Security Gaps
5. **No Real Production STRIP Implementation (Missing/Broken in 5/5):** Only `cipherlens` claims STRIP, and its production `strip.py` feeds random Gaussian noise instead of superimposing candidate test images with clean reference images (`0.5 * x_test + 0.5 * x_clean_i`).
6. **Weak / Unsupported Blended & Dynamic Triggers:**
   - `cvassure` honestly measures **0.20 median TPR@1%FPR** on faint whole-image blended triggers (`unsupported`).
   - None of the 5 repos handle input-aware/warping triggers (e.g., WaNet) or clean-label feature-collision poisoning without retraining.
7. **Object Detection Backdoor Gap (`COCO`/`YOLO`):**
   - Data poisoning checks work on image crops/embeddings, **but model-level Neural Cleanse / Trigger Reconstruction across all 5 repos only targets classification logits**, not YOLO/Faster-RCNN bounding-box/objectness heads (aside from `cipherlens`'s unintegrated, randomly-initialized `FasterRCNNSurrogate`).
8. **Score Calibration in Live Audits:** Only `cvassure` implements isotonic score calibration (`score/calibrate.py`), and only for offline sweeps with ground truth; none provide uncertainty-calibrated scores for live unlabeled datasets (except `cvassure`'s Beta-Binomial posterior on contributor/batch flag rates).
9. **False-Positive Control on Aerial/Dense Imagery (`sih-prototype`):** `sih-prototype`'s `evaluation_metrics.json` demonstrates that naive perceptual-hash thresholds generate massive false positives (48 FPs on 81 samples) on visually similar aerial scenes; multi-signal corroboration (like `cvassure`'s multi-angle pHash + high embedding cosine + min cluster size) is essential.

---

## 3. Provenance, Ledger & Governance Gaps
10. **Disconnected or Incomplete Provenance Properties:**
    - `trustlayer` has persistent SQLite nonces + pinned key verification, **but lacks** per-record `seq` monotonic sequence checking, timestamp regression checking, `input_phash`, and Merkle proofs.
    - `cvassure` has `seq` + `nonce` + `timestamp` + `input_phash` + multi-org `CustodyChain`, **but lacks** persistent cross-run nonce storage (SQLite) and Merkle proofs.
    - `visionguard` has Merkle roots + `TrustPassport` + `BlastRadiusGraph`, **but omits** `preprocessing_config` and `inference_config` from `record_hash` and lacks nonce reuse checks.
    - **No single repo unifies all 15 inference provenance controls together.**
11. **Missing Unified Asset Lineage Persistence:** `visionguard`'s `BlastRadiusGraph` is purely in-memory (lost on server restart) and seeded with hardcoded demo nodes in `app.py`; none of the five repos persist the `Contributor -> Batch -> Dataset -> Model -> Inference` DAG in SQLite alongside `findings` and `ledger_blocks`.
12. **Fake Blockchain Integration (`sih-prototype`):** `sih-prototype` claims Hyperledger Fabric integration while writing to a local JSON file. No repository provides a genuine, optional external ledger anchor (e.g., anchoring signed Merkle checkpoints to an external witness/Fabric gateway when configured, while honestly reporting `LOCAL_LEDGER_ONLY` when air-gapped).

---

## 4. Verification & Reproducibility Gaps
13. **Environment-Dependent Offline Drift:** `visionguard` attempts `MobileNet_V3_Small_Weights.DEFAULT` downloads on cache miss; `cvassure` and `visionguard` lack pinned dependency lockfiles (`requirements-lock.txt`).
14. **Disconnected Frontend/Backend Contracts:** `sih-prototype` and `visionguard` have production endpoints returning hardcoded demo numbers (`/api/visual_evidence/list`, `/api/model/audit`, `/api/shift/metrics`) and frontend fixture fallbacks that mask real backend errors.
