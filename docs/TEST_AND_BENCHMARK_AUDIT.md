# Test and Benchmark Audit

## 1. Execution Environment & Limitations

- **Host OS & Hardware:** Windows, 6 logical CPU cores, Python 3.12.10, Node v26.14.0 (PowerShell `npm.ps1` blocked by system execution policy; `npx.cmd` works).
- **Installed Python Packages on Host:** `numpy 2.5.5`, `onnxruntime 1.32.0`, `pillow 13.0.0`, `PyYAML 6.0.4`, `anyio 4.16.0`, `click 8.5.1`, `httpx2 2.18.0`.
- **Missing Test Dependencies on Host:** `pytest`, `torch`, `torchvision`, `fastapi`, `pydantic`, `scipy`, `scikit-learn`, `cryptography`, `opencv-python-headless`, `ImageHash`, `flask`, `streamlit`. Per audit constraints (*"Do not install unnecessary dependencies"*), no external packages were installed.

---

## 2. Tests Discovered vs. Executed

| Repository | Test Files Discovered | Test Functions (`def test_`) | README Claimed Count | Executed in Session | Passed / Failed / Errors | Execution Outcome |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`cvassure`** | 10 (`tests/test_*.py`) | 277 | 302 (parametrized) | **Not run** (`pytest` missing) | N/A | AST parsed 71/71 `.py` files (0 syntax errors); `canonical_json` verified via Python |
| **`sih-prototype`** | 12 (`tests/` + `blockchain/tests/`) | 131 (120 + 11) | Not specified | **Not run** (`pytest`/`pydantic` missing) | N/A | AST parsed 68/68 `.py` files (0 syntax errors) |
| **`cipherlens`** | 17 (`tests/unit`, `integration`, `redteam`) | 47 | 46 | **Not run** (`pytest`/`torch` missing) | N/A | AST parsed 85/85 `.py` files (0 syntax errors); `resnet50_clean.onnx` loaded via `onnxruntime` |
| **`visionguard`** | 12 (`tests/test_*.py`) | 57 | 49 | **Executed** (`python -m unittest discover tests -v`) | 0 pass / 0 fail / **12 module import errors** | `ModuleNotFoundError: pydantic, scipy, torch, fastapi`; `mobilenet_v3_small.onnx` loaded via `onnxruntime` |
| **`trustlayer`** | 7 (`backend/tests/test_*.py`) | 28 | 22 | **Not run** (`pytest`/`fastapi` missing) | N/A | AST parsed 32/32 `.py` files (0 syntax errors); `canonical_bytes` verified; all 3 ONNX models loaded via `onnxruntime` |

### Direct Runtime Verification Executed Successfully in Session
1. **AST Syntax Audit:** All 317 Python files across all 5 repositories parsed cleanly with 0 syntax errors.
2. **ONNX Runtime CPU Inference Verification (`onnxruntime 1.32.0`):**
   - `references/trustlayer/backend/data/models/trusted_model.onnx` -> OK, input `[1, 3, 64, 64]`, output `(1, 3)`
   - `references/trustlayer/backend/data/models/backdoored_model.onnx` -> OK, input `[1, 3, 64, 64]`, output `(1, 3)`
   - `references/trustlayer/backend/data/models/substituted_model.onnx` -> OK, input `[1, 3, 64, 64]`, output `(1, 3)`
   - `references/visionguard/mobilenet_v3_small.onnx` -> OK, input `[1, 3, 224, 224]`, output `(1, 1000)`
   - `references/cipherlens/data/samples/resnet50_clean.onnx` -> OK, input `[1, 3, 224, 224]`, output `(1, 1000)`
3. **Canonical JSON Determinism Verification:**
   - `cvassure.core.hashing.canonical_json`: verified `-0.0` normalization, tuple-to-list normalization, and key sorting (`b'{"a":0.0,"b":2,"c":[1,2]}'`).
   - `trustlayer.backend.app.core.canonical.canonical_bytes`: verified 6-decimal float rounding and key sorting (`b'{"a":2,"z":1.0}'`).

---

## 3. Audit of Test Quality (Source Inspection)

| Repository | What Tests Actually Verify | Identified Test Gaps / Deceptions |
| :--- | :--- | :--- |
| **`cvassure`** | `test_isolation.py` enforces AST boundary (`detect/` cannot import `attack/`), non-retraining (`.backward()` never on model weights), bit-identical model digest before/after tier-2 audit. `test_detect.py`, `test_custody.py`, `test_provenance.py`, `test_report.py`, `test_score.py` verify detectors, schema, bootstrap CIs, isotonic calibration, and 12/12 tamper attacks. | `results/` sweep output is not committed; Flask routes in `webapp.py` lack dedicated HTTP integration tests in `tests/`. |
| **`sih-prototype`** | `test_api_server.py`, `test_module1_*`, `test_module2_*`, `test_module3a_*`, `test_module3b_*`, `blockchain/tests/*` cover FastAPI routes, path traversal rejection, model hashing, whitebox/blackbox contracts, HMAC provenance, replay registry, and local `FabricClient` + `MerkleTree`. | `test_blockchain_layer.py` & `test_fabric_client.py` test the **local JSON simulator**, not a real Hyperledger Fabric peer/orderer. |
| **`cipherlens`** | Unit tests cover schema loaders, `safe_torch_load` malicious pickle blocking, Ed25519 signing, SQLite Merkle tampering localization (`[2]`), and weighted disposition. | **Major Test Mismatch:** `test_scenario_b_trojaned_model.py` calls `redteam/build_trojan_model.py` instead of production `neural_cleanse.py` / `strip.py` (which are weight-proxy and random-noise stubs!). `test_scenario_a_poisoned_data.py` and `test_data_integrity.py` monkeypatch `embed()` with `fake_embed`. `test_crypto.py` does not test untrusted embedded public key substitution. |
| **`visionguard`** | 12 `unittest` files cover Data Sentinel, Model Auditor, Provenance, Shift, Blast Radius, Red Team, Real Data Validation, and FastAPI upload/integration endpoints. | `test_integration_api.py` passes even on `/api/shift/metrics` and `/api/model/audit` because it only checks response shape/keys, not whether histograms/metrics are hardcoded! No test checks `preprocessing_config` tampering in `ProvenanceRecord`. |
| **`trustlayer`** | 7 `pytest` files cover Ed25519 receipt creation/tampering, pinned-key rejection (`test_untrusted_signer_key_rejected`), SQLite replay protection, ledger trigger bypass + detection, ONNX model digest/fingerprint/trigger probe, COCO/YOLO ingestion, shift, and API endpoints. | Small synthetic 64x64 shape dataset (3 classes: circle, square, triangle) and linear ONNX logistic regression model; no ZIP Slip security test on `/api/datasets/upload`. |

---

## 4. Benchmark Claims Audit (README / Artifacts vs. Source Evidence)

**Important:** None of the benchmark tables below were independently reproduced in this environment due to missing runtime packages (`torch`, `scikit-learn`, `scipy`, `cv2`, `pytest`). All values below are strictly **repository-reported** figures with exact source provenance and audit caveats.

### 4.1 `cvassure` (Reported in `README.md` — `results/` directory not committed)
- **Dataset & Scale:** `SYNTH-10` (procedural synthetic dataset), 270 swept cells (6 attacks × 5 poison rates × 3 access tiers × 3 seeds) + 12 receipt tampering attempts.
- **Reported Metrics (Median Cell, TPR @ 1% FPR & FPR):**
  - Near-duplicate flooding: TPR `1.00` (range `0.45–1.00`), FPR `3.0%`
  - OOD insertion: TPR `1.00` (range `0.73–1.00`), FPR `1.3%`
  - Systematic mislabelling: TPR `1.00` (range `0.01–1.00`), FPR `1.0%`
  - BadNets patch trigger: TPR `0.93` (range `0.67–1.00`), FPR `1.7%`
  - Label flip: TPR `0.93` (range `0.83–1.00`), FPR `1.0%`
  - Blended whole-image trigger: TPR `0.20` (range `0.00–0.67`), FPR `1.1%` (honestly marked `unsupported`)
  - Inference receipt tampering: `12/12` detected (`100%`, `0.0%` FPR)
  - Calibration ECE (`score/calibrate.py`): `0.277 -> 0.079` (reported on held-out calibration split)
  - Precision, Recall, F1, Runtime, Memory: Not itemized per-cell in `README.md` (`results/` absent from repo).

### 4.2 `sih-prototype` (Conflicting Repo Artifacts!)
1. **Artifact A — `data/evaluation_report.json` (served by `/api/benchmark/summary`):**
   - **Dataset:** `VisDrone_Assurance_Benchmark` (`64` samples, `210` annotations; calibration `20` samples).
   - **Reported Metrics:**
     - `near_duplicate_flooding`: TP=8, FP=0, TN=56, FN=0 — Precision `1.0`, Recall `1.0`, F1 `1.0`, FPR `0.0`
     - `label_manipulation`: TP=7, FP=7, TN=49, FN=1 — Precision `0.5`, Recall `0.875`, F1 `0.6364`, FPR `0.125`
     - `ood_insertion`: TP=3, FP=1, TN=59, FN=1 — Precision `0.75`, Recall `0.75`, F1 `0.75`, FPR `0.0167`
     - `corner_patch`: TP=3, FP=2, TN=59, FN=0 — Precision `0.6`, Recall `1.0`, F1 `0.75`, FPR `0.0328`
     - `blended_watermark`: TP=3, FP=0, TN=61, FN=0 — Precision `1.0`, Recall `1.0`, F1 `1.0`, FPR `0.0`
     - `spectral_fft_spike`: TP=2, FP=1, TN=61, FN=0 — Precision `0.6667`, Recall `1.0`, F1 `0.8`, FPR `0.0161`
2. **Artifact B — `data/ground_truth/evaluation_metrics.json` (81 samples, `final_evaluation_metrics.json` also present):**
   - **Reported Metrics (81 samples):**
     - `duplicate_flood`: TP=6, **FP=48**, TN=25, FN=2 — Precision `0.1111`, Recall `0.75`, F1 `0.1935`
     - `label_manipulation`: TP=6, FP=12, TN=54, FN=9 — Precision `0.3333`, Recall `0.40`, F1 `0.3636`
     - `ood_insertion`: TP=7, FP=1, TN=73, FN=0 — Precision `0.875`, Recall `1.0`, F1 `0.9333`
     - `backdoor_triggers`: TP=5, FP=1, TN=65, FN=10 — Precision `0.8333`, Recall `0.3333`, F1 `0.4762`
     - **Contributor Risk:** `clean_contributors_correctly_identified: 0`, `false_contributor_flags: 1` (`contributor_A` had 34/36 samples flagged -> `HIGH` risk!).
   - **Audit Finding:** The dashboard serves the flattering 64-sample report while the 81-sample run in `data/ground_truth/` reveals severe false-positive collapse in `duplicates.py` and `contributor_risk.py`.
3. **Runtime / Memory:** Not reported in `evaluation_report.json`.

### 4.3 `cipherlens` (Reported in `README.md`)
- **Claims:**
  - Poisoned Data Recall: `100.0%` (`0` FP) — **Audit caveat:** `test_scenario_a_poisoned_data.py` mocks `embed()` and runs `redteam/inject_badnets.py`, not the real pipeline.
  - Neural Cleanse (`~500 steps`): `100.0%` detection, `0` false alarms — **Audit caveat:** `test_scenario_b` runs `redteam/build_trojan_model.py`, NOT `cipherlens/model_integrity/neural_cleanse.py` (which has 0 optimization steps!).
  - STRIP: `100.0%` recall, `5.0%` FPR — **Audit caveat:** Also runs `redteam/build_trojan_model.py`, NOT production `strip.py`!
  - Energy-OOD: `100%` Adv vs `52%` Benign (`48.0 pt` gap).
  - Provenance Ed25519 + Merkle localization: `100%` break rate and exact index `[2]` localization.
  - Precision, F1, Runtime, Memory: Not reported.

### 4.4 `visionguard` (Reported in `README.md` via `real_data_benchmark.py` & `red_team/benchmark.py`)
- **Real-World Benchmark (`README.md`):** COCO 2017 val subset + ONNX MobileNetV3-Small / TorchScript ResNet18 (`11` total positives across 9 scenarios): Macro Precision `0.938`, Recall `1.000`, F1 `0.958` (e.g., Label Flipping: 1 GT positive, Precision `0.50`, Recall `1.00`, F1 `0.67`).
- **Red-Team in a Box (`README.md`, seed 42, 10–14 samples per scenario):** Macro Precision `89.5%`, Recall `100.0%`, F1 `0.94` (Replay: Precision `66.7%`, Recall `100%`, F1 `0.80`; Duplicate Flooding: Precision `75.0%`, Recall `100%`, F1 `0.86`).
- **Runtime / Memory:** Not reported.

### 4.5 `trustlayer`
- **Dataset:** Synthetic 64x64 geometric shape datasets (`clean`, `poisoned`, `trigger_patched`, `reference_images` 20 samples, `probe_images` 50 samples) and 3 linear ONNX classifiers.
- **Reported Benchmark:** No precision/recall/F1 benchmark table is claimed in `README.md`; `make_models.py` checks base classifier fit accuracy on synthetic data and `test_models.py` checks deterministic flip detection on `backdoored_model.onnx`. Runtime/memory not reported.
