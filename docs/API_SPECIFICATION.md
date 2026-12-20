# VISIONTRUST API Specification (`/api/v1`)

**Project:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Transport:** REST JSON + `multipart/form-data` (uploads) · OpenAPI 3.1 (`/api/v1/openapi.json`, `/docs`)

---

## 1. Global Conventions

- **Base Prefix:** `/api/v1`
- **Authentication:** `Authorization: Bearer <token_or_api_key>`
  - Public endpoints: `GET /api/v1/health`, `POST /api/v1/auth/login`, `POST /api/v1/reports/passport/verify`
  - All other endpoints enforce strict RBAC across `admin`, `auditor`, `contributor`, `model_authority`, `verifier`.
  - **Current Implementation Notice (Phase 4):** Authentication/RBAC middleware is **not yet enforced** on `/api/v1/datasets/*` endpoints while `/api/v1/auth/*` routes remain unimplemented; do not expose the Phase 4 backend beyond trusted local development until authentication/RBAC integration is completed.
- **Standard Error Envelope (`4xx` / `5xx`):**
  ```json
  {
    "error": {
      "code": "INVALID_INPUT",
      "message": "Human-readable error description.",
      "detail": null,
      "request_id": "req_8c12e4ab"
    }
  }
  ```
- **Standard Pagination Query Params (list endpoints):** `?page=1&page_size=25&search=&sort_by=&sort_dir=desc`
- **Canonical Response Fields:** JSON responses return consistent `disposition` (`ACCEPT | REVIEW | QUARANTINE | UNAVAILABLE`), `severity` (`LOW | MEDIUM | HIGH | CRITICAL`), ISO-8601 UTC timestamps, and explicit `limitations[]` wherever analytical bounds apply.

---

## 2. System, Health & Auth / Admin Endpoints

| Method & Path | Roles Allowed | Request Body / Params | Response Contract |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/health` | Public | — | `{ "status": "ok", "version": "1.0.0", "db_status": "ok", "offline_strict": true, "embedder_available": true }` |
| `GET /api/v1/coverage` | Authenticated | — | Dynamic capability matrix reporting active engines, max tier, and known limitations |
| `POST /api/v1/auth/login` | Public | `{ "email": "...", "password": "..." }` | `{ "access_token": "...", "token_type": "bearer", "expires_in": 3600, "user": UserOut }` |
| `GET /api/v1/auth/me` | Authenticated | — | `{ "user_id": "...", "email": "...", "role": "...", "actor_id": "..." }` |
| `GET /api/v1/admin/actors` | `admin`, `auditor` | Pagination | `Paginated[ActorOut]` (pinned key fingerprints, PEM preview, status) |
| `POST /api/v1/admin/actors` | `admin` | `{ "actor_id": "...", "organization": "...", "role": "...", "public_key_pem": "..." }` | `201 Created`: `ActorOut` |
| `POST /api/v1/admin/actors/{actor_id}/revoke` | `admin` | `{ "reason": "..." }` | `ActorOut` (`status = "REVOKED"`) |
| `GET /api/v1/admin/users` | `admin` | Pagination | `Paginated[UserOut]` (never exposes `password_hash`) |
| `POST /api/v1/admin/users` | `admin` | `{ "name", "email", "password", "role", "actor_id?" }` | `201 Created`: `UserOut` |
| `GET /api/v1/admin/api-keys` | `admin` | — | `ApiKeyOut[]` (`key_prefix` only; secret never returned after creation) |
| `POST /api/v1/admin/api-keys` | `admin` | `{ "user_id", "label", "role", "expires_days?" }` | `201 Created`: `{ "key": ApiKeyOut, "plaintext_secret_once": "vt_..." }` |
| `POST /api/v1/admin/api-keys/{key_id}/revoke` | `admin` | — | `ApiKeyOut` (`status = "REVOKED"`) |

---

## 3. Dataset Assurance Endpoints (`/api/v1/datasets`)

| Method & Path | Roles Allowed | Request | Response Contract |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/datasets/upload` | `contributor`, `auditor`, `admin` | Multipart: `file` (`.zip`), `name`, `format` (`coco\|yolo\|imagefolder\|manifest`), optional `contributors_csv` | `201 Created`: `DatasetOut` (`dataset_id`, `content_digest_sha256`, `images_only_digest_sha256`, `total_samples`, `classes`) |
| `GET /api/v1/datasets` | Authenticated | `?disposition=&search=&page=&page_size=` | `Paginated[DatasetOut]` |
| `GET /api/v1/datasets/{dataset_id}` | Authenticated | — | `DatasetDetailOut` (summary counts, contributor risk aggregates, latest run) |
| `GET /api/v1/datasets/{dataset_id}/samples` | Authenticated | `?anomaly_flag=&contributor_id=&batch_id=&page=&page_size=` | `Paginated[DatasetSampleOut]` (metadata, hashes, risk score, anomaly flag) |
| `GET /api/v1/datasets/{dataset_id}/samples/{sample_id}/image` | Authenticated | — | Raw validated image stream (`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`) |
| `GET /api/v1/datasets/{dataset_id}/manifest` | Authenticated | — | Deterministic canonical manifest + live post-ingestion integrity check (`modified_files`, `missing_files`, `unexpected_files`) |
| `POST /api/v1/datasets/{dataset_id}/audit` | `auditor`, `admin` | `{ "access_tier": 0\|1\|2, "sync": true\|false }` | `202 Accepted` or `200 OK` (`sync=true`): `AuditRunDetailOut` (`status`, `findings`) |
| `GET /api/v1/datasets/{dataset_id}/audits/{run_id}` | Authenticated | — | `AuditRunDetailOut` (job status `QUEUED \| RUNNING \| COMPLETED \| FAILED \| INTERRUPTED` + findings) |
| `GET /api/v1/datasets/{dataset_id}/findings` | Authenticated | `?severity=&detector_id=&contributor_id=&page=&page_size=` | `Paginated[FindingOut]` |
| `DELETE /api/v1/datasets/{dataset_id}` | `admin` | — | `200 OK` if no immutable audit run references exist; otherwise `409 DATASET_REFERENCED` |

---

## 4. Model Assurance Endpoints (`/api/v1/models`)

| Method & Path | Roles Allowed | Request | Response Contract |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/models/register` | `model_authority`, `admin` | Multipart: `file` (`.onnx` / `.safetensors`), `name`, `version`, `format`, `declared_access_tier`, optional `pinned_trusted_sha256`, `golden_inputs_zip?` | `201 Created`: `ModelOut` (`model_id`, `file_sha256`, `weight_digest_sha256`, `graph_hash_sha256`, `status`) |
| `GET /api/v1/models` | Authenticated | `?status=&format=&search=&page=&page_size=` | `Paginated[ModelOut]` |
| `GET /api/v1/models/{model_id}` | Authenticated | — | `ModelDetailOut` (fingerprint summary, layer stats, `unavailable_checks[]`, `limitations[]`) |
| `POST /api/v1/models/{model_id}/verify` | `auditor`, `model_authority`, `admin` | Multipart optional candidate `file?` OR JSON `{ "declared_access_tier": 0\|1\|2, "reference_sha256?": "..." }` | `ModelVerificationOut` (`digest_match`, `structural_valid`, `behavioral_agreement`, `anomalies[]`, `unavailable_checks[]`, `limitations[]`, `disposition`) |
| `GET /api/v1/models/{model_id}/audits` | Authenticated | Pagination | `Paginated[ModelAuditEntryOut]` |
| `GET /api/v1/models/audits` | Authenticated | Pagination | `Paginated[ModelAuditEntryOut]` (global model audit history) |

---

## 5. Inference & Cryptographic Receipt Endpoints (`/api/v1/inference`)

| Method & Path | Roles Allowed | Request | Response Contract |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/inference/run` | `verifier`, `auditor`, `admin` | Multipart: `image` file, `model_id`, `stream_id`, `preproc_config_json`, `inference_config_json` | `201 Created`: `{ "record": InferenceRecordOut, "receipt": InferenceReceiptOut }` |
| `GET /api/v1/inference/history` | Authenticated | `?model_id=&stream_id=&page=&page_size=` | `Paginated[InferenceRecordOut]` |
| `GET /api/v1/inference/receipts` | Authenticated | `?stream_id=&nonce_status=&page=&page_size=` | `Paginated[InferenceReceiptOut]` |
| `GET /api/v1/inference/receipts/{receipt_id}` | Authenticated | — | `InferenceReceiptOut` (full canonical receipt metadata + pinned signer fingerprint) |
| `POST /api/v1/inference/verify` | `verifier`, `auditor`, `admin` | `{ "receipt_id?": "...", "receipt?": {...}, "image_b64?": "...", "preproc_config?": {...}, "inference_config?": {...}, "output_payload?": [...] }` | `ReceiptVerificationOut` (`overall_status: PASS\|FAIL`, 11 explicit check fields including `NONCE_REPLAY`, `SIGNATURE`, `PINNED_KEY`, `SEQUENCE`, `CHAIN_LINK`, plus `limitations[]`) |
| `POST /api/v1/inference/verify-batch` | `verifier`, `auditor`, `admin` | `{ "receipts": [...] }` | `{ "valid_count": int, "failed_count": int, "results": ReceiptVerificationOut[] }` |

---

## 6. Distribution Shift Endpoints (`/api/v1/shift`)

| Method & Path | Roles Allowed | Request | Response Contract |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/shift/profiles` | `auditor`, `admin` | `{ "name": "...", "dataset_id": "..." }` | `201 Created`: `ReferenceProfileOut` |
| `GET /api/v1/shift/profiles` | Authenticated | Pagination | `Paginated[ReferenceProfileOut]` |
| `POST /api/v1/shift/compare` | `auditor`, `admin` | `{ "reference_profile_id": "...", "target_dataset_id": "..." }` | `201 Created`: `ShiftComparisonOut` (PSI, KS+BH, Wasserstein, MMD, histograms, classification, `disclaimer`) |
| `GET /api/v1/shift/comparisons` | Authenticated | Pagination | `Paginated[ShiftComparisonOut]` |
| `GET /api/v1/shift/findings` | Authenticated | `?comparison_id=&severity=&page=&page_size=` | `Paginated[FindingOut]` |

---

## 7. Provenance, Custody & Ledger Endpoints (`/api/v1/provenance`, `/api/v1/ledger`)

| Method & Path | Roles Allowed | Request | Response Contract |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/provenance/custody` | Authenticated | `?chain_id=&asset_id=` | `CustodyEventOut[]` |
| `POST /api/v1/provenance/custody/{chain_id}/hops` | `contributor`, `model_authority`, `auditor`, `admin` | `{ "asset_type", "asset_id", "stage", "input_digest", "output_digest", "description" }` | `201 Created`: `CustodyEventOut` (signed with server/actor key & chained to prior hop) |
| `POST /api/v1/provenance/custody/{chain_id}/verify` | Authenticated | — | `{ "chain_id": "...", "valid": bool, "hops_verified": int, "errors": [...] }` |
| `GET /api/v1/provenance/lineage/{node_id}` | Authenticated | `?depth=3` | `{ "root": LineageNodeOut, "nodes": LineageNodeOut[], "edges": LineageEdgeOut[], "impacted_assets": [...] }` |
| `POST /api/v1/provenance/verify` | Authenticated | `{ "asset_type": "dataset\|model", "asset_id": "..." }` | `{ "custody_valid": bool, "lineage_complete": bool, "ledger_anchored": bool, "checks": [...] }` |
| `GET /api/v1/ledger/blocks` | Authenticated | `?event_type=&page=&page_size=` | `Paginated[LedgerEntryOut]` |
| `GET /api/v1/ledger/blocks/{block_index}` | Authenticated | — | `LedgerEntryOut` |
| `POST /api/v1/ledger/verify` | `auditor`, `verifier`, `admin` | — | `{ "valid": bool, "total_blocks": int, "first_bad_block": int\|null, "reason": str\|null, "honesty_note": "..." }` |
| `GET /api/v1/ledger/checkpoints` | Authenticated | — | `MerkleCheckpointOut[]` |
| `POST /api/v1/ledger/checkpoints` | `auditor`, `admin` | — | `201 Created`: `MerkleCheckpointOut` (signed Merkle root + inclusion proof helper) |

---

## 8. Reports & Trust Passport Endpoints (`/api/v1/reports`)

| Method & Path | Roles Allowed | Request | Response Contract |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/reports/generate` | `auditor`, `admin` | `{ "run_id": "...", "title?": "..." }` | `201 Created`: `ReportOut` (with Trust Passport digest & signature) |
| `GET /api/v1/reports` | Authenticated | `?disposition=&page=&page_size=` | `Paginated[ReportOut]` |
| `GET /api/v1/reports/{report_id}` | Authenticated | — | `ReportDetailOut` |
| `GET /api/v1/reports/{report_id}/download` | Authenticated | `?format=json\|pdf` | `application/json` or `application/pdf` attachment (`Content-Disposition`) |
| `GET /api/v1/reports/passport/{run_id}` | Authenticated | — | Signed `TrustPassportOut` JSON |
| `POST /api/v1/reports/passport/verify` | Public / Authenticated | `{ "passport": {...} }` | `{ "valid": bool, "signer_actor_id": "...", "pinned_key_fingerprint": "...", "digest_match": bool, "signature_valid": bool }` |
