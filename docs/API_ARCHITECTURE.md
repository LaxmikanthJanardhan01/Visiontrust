# VISIONTRUST API Architecture (`/api/v1`)

All endpoints enforce Pydantic v2 strict validation, pinned Ed25519 verification, API-key/RBAC authorization (configured via local `actors` table; disabled only in explicit `--dev-insecure` mode), and zero mock fallbacks.

---

## 1. Authentication & Security Conventions
- **Header:** `Authorization: Bearer <api_key>` (mapped via SHA-256 to `actors.api_key_hash` and `actors.role`).
- **Upload Limits:** `MAX_UPLOAD_MB` (default 250 MB), ZIP extraction max files (`10,000`), max uncompressed size (`1 GB`), strict `is_relative_to()` + no-symlink validation.
- **Error Contract:** Standard RFC 7807 / FastAPI `{"detail": ..., "code": ...}` responses; frontend **never** masks errors with mock fixtures.

---

## 2. Endpoint Specification

### A. System, Health & Keyring
| Method & Path | Role | Request | Response |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/health` | Public | — | `{status, version, offline_strict, embedder, db_status}` |
| `POST /api/v1/actors` | `admin` | `{actor_id, role, public_key_pem?}` | Creates/registers Ed25519 keypair or pins external pubkey |
| `GET /api/v1/actors` | `auditor` | — | Lists registered actors & pinned public key fingerprints |

### B. Dataset Integrity & Custody
| Method & Path | Role | Request | Response |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/datasets/ingest` | `contributor`, `auditor` | Multipart `.zip` + optional `contributors.csv` + `dataset_name` | `{dataset_id, format, content_digest, total_samples}` |
| `POST /api/v1/datasets/{dataset_id}/audit` | `auditor` | `{access_tier?, model_id?, reference_profile_id?}` | Runs Data Sentinel + Contributor/Batch Beta-Binomial + Shift; returns `AuditRunSummary` |
| `GET /api/v1/datasets/{dataset_id}/findings` | `auditor` | Query filters (`severity`, `detector`, `contributor_id`) | Paginated `Finding[]` with evidence & heatmaps |
| `POST /api/v1/custody/chains/{chain_id}/hops` | `contributor`, `model_authority`, `auditor` | `{stage, actor_id, asset_digest, description, signature}` | Appends signed custody handoff hop |
| `POST /api/v1/custody/chains/{chain_id}/verify` | `auditor`, `verifier` | — | Verifies multi-org Ed25519 signatures + handoff digest continuity |

### C. Model Integrity
| Method & Path | Role | Request | Response |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/models/enroll` | `model_authority`, `admin` | Multipart `.onnx`/`.ts`/`.safetensors` + `{version, access_tier}` | Computes SHA-256, weight digest, graph hash, 200-probe behavioral fingerprint; persists in `models_registry` |
| `POST /api/v1/models/{model_id}/audit` | `auditor` | Optional candidate model file + `{declared_access_tier, dataset_id?}` | Runs Tier 0 (200-probe + STRIP), Tier 1 (weight digest/stats), Tier 2 (Neural Cleanse / spectral); returns `ModelAuditResult` |
| `GET /api/v1/models` | `auditor` | — | Lists enrolled model versions, digests, and dispositions |

### D. Inference Provenance & Replay Protection
| Method & Path | Role | Request | Response |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/inference/run` | `verifier`, `auditor` | Multipart image + `{model_id, stream_id, preproc_config, inference_config}` | Executes ONNX model, binds SHA-256+pHash+configs+output, signs Ed25519 receipt, stores nonce in SQLite, appends ledger |
| `POST /api/v1/provenance/verify` | `verifier`, `auditor` | `{receipt, image_b64?, preproc_config, inference_config, output}` | Field-by-field verification (`INPUT_HASH`, `MODEL_HASH`, `PREPROC_HASH`, `INF_HASH`, `OUTPUT_HASH`, `SIGNATURE_PINNED`, `NONCE_REPLAY`, `SEQUENCE`, `TIMESTAMP`, `CHAIN_LINK`) |
| `POST /api/v1/provenance/verify-batch` | `verifier`, `auditor` | JSONL stream of receipts | Batch chain verification naming exact failure codes per sequence |

### E. Distribution Shift, Blast Radius, Governance & Ledger
| Method & Path | Role | Request | Response |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/shift/profiles` | `auditor` | `{dataset_id}` | Builds reference statistical + embedding profile |
| `POST /api/v1/shift/analyze` | `auditor` | `{reference_profile_id, target_dataset_id}` | Runs MMD + KS(BH) + PSI + Wasserstein + physical attribution + `DRIFT` vs `SUSPICIOUS` |
| `GET /api/v1/blast-radius/{node_id}` | `auditor` | — | Queries SQLite `lineage_edges` DAG downstream/upstream; returns impacted assets + Mermaid graph |
| `GET /api/v1/reports/{run_id}/passport` | `auditor`, `verifier` | — | Returns Ed25519-signed `TrustPassport` JSON |
| `POST /api/v1/reports/passport/verify` | `verifier`, `public` | `{passport}` | Verifies Trust Passport canonical digest + pinned Ed25519 signature |
| `GET /api/v1/reports/{run_id}/html` | `auditor` | — | Self-contained offline HTML assurance report (inline CSS + base64 images) |
| `GET /api/v1/ledger/blocks` | `auditor` | `?offset=0&limit=100` | Paginated append-only ledger blocks |
| `POST /api/v1/ledger/verify` | `auditor`, `verifier` | — | Recomputes chain hashes, Ed25519 block signatures, and Merkle root; localizes first bad block |
| `POST /api/v1/ledger/checkpoints` | `admin`, `auditor` | — | Exports signed Merkle checkpoint + inclusion proofs for offline out-of-band witnessing |
| `GET /api/v1/coverage` | `auditor`, `public` | — | Dynamic capability & limitation matrix derived from actual registered detectors/tiers |
