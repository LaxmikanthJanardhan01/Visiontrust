# VISIONTRUST Database Schema (SQLite WAL + Alembic)

**Project:** VISIONTRUST — *Evidence Over Blind Trust.*  
**Engine:** SQLite 3 (WAL Mode) via SQLAlchemy 2.0 ORM, managed exclusively through **Alembic** migrations.

> [!IMPORTANT]
> Schema changes MUST only be applied via versioned Alembic migrations (`alembic revision --autogenerate` + review + `alembic upgrade head`). Manual ad-hoc `ALTER TABLE` edits outside migrations are prohibited.

---

## 1. SQLite Connection Pragmas

Applied on every SQLAlchemy engine connection checkout:

```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

---

## 2. Normalized Entity-Relationship Overview

18 normalized domain tables (13 core provenance/audit tables plus companion identity, shift, and reporting tables) with zero duplicate entities:

```mermaid
erDiagram
    ACTORS ||--o{ USERS : belongs_to
    USERS ||--o{ API_KEYS : owns
    ACTORS ||--o{ DATASETS : submits
    DATASETS ||--o{ DATASET_SAMPLES : contains
    ACTORS ||--o{ MODELS_REGISTRY : registers
    DATASETS ||--o{ AUDIT_RUNS : dataset_subject
    MODELS_REGISTRY ||--o{ AUDIT_RUNS : model_subject
    AUDIT_RUNS ||--o{ FINDINGS : produces
    DATASETS ||--o{ REFERENCE_PROFILES : summarized_by
    REFERENCE_PROFILES ||--o{ DISTRIBUTION_COMPARISONS : baseline_for
    DATASETS ||--o{ DISTRIBUTION_COMPARISONS : target_of
    MODELS_REGISTRY ||--o{ INFERENCE_RECEIPTS : produces
    RECEIPT_NONCES ||--|| INFERENCE_RECEIPTS : binds
    LINEAGE_NODES ||--o{ LINEAGE_EDGES : connects
    ACTORS ||--o{ CUSTODY_RECORDS : signs
    ACTORS ||--o{ LEDGER_BLOCKS : signs
    MERKLE_CHECKPOINTS }o--o{ LEDGER_BLOCKS : commits_range
    AUDIT_RUNS ||--o{ REPORTS : generates
```

---

## 3. Complete Table Specifications, Constraints & Deletion Rules

### 3.1 `actors` (Cryptographic Signer Identities & Organizations)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `actor_id` | `TEXT` | `PRIMARY KEY` | e.g. `act-node-local`, `act-contributor-01` |
| `organization` | `TEXT` | `NOT NULL` | Organization or operational unit name |
| `role` | `TEXT` | `NOT NULL`, `CHECK (role IN ('admin','auditor','contributor','model_authority','verifier'))` | Authority role |
| `public_key_pem` | `TEXT` | `NOT NULL` | Pinned Ed25519 SPKI PEM |
| `public_key_sha256` | `TEXT` | `NOT NULL`, `UNIQUE` | Hex SHA-256 fingerprint of pinned public key |
| `status` | `TEXT` | `NOT NULL DEFAULT 'ACTIVE'`, `CHECK (status IN ('ACTIVE','REVOKED'))` | Key revocation state |
| `created_at_utc` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

- **Deletion Rule:** Soft revocation (`status = 'REVOKED'`) instead of hard delete to preserve historical signature verification (`ON DELETE RESTRICT` from referencing tables).

### 3.2 `users` (Console & API User Accounts)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `user_id` | `TEXT` | `PRIMARY KEY` | UUID / deterministic slug |
| `actor_id` | `TEXT` | `REFERENCES actors(actor_id) ON DELETE SET NULL` | Optional linked organizational signer |
| `name` | `TEXT` | `NOT NULL` | Display name |
| `email` | `TEXT` | `NOT NULL`, `UNIQUE` | Login identifier (lowercased) |
| `password_hash` | `TEXT` | `NOT NULL` | Salted PBKDF2-HMAC-SHA256 / Argon2id hash |
| `role` | `TEXT` | `NOT NULL`, `CHECK (role IN ('admin','auditor','contributor','model_authority','verifier'))` | Effective RBAC role |
| `status` | `TEXT` | `NOT NULL DEFAULT 'ACTIVE'`, `CHECK (status IN ('ACTIVE','DISABLED'))` | Account state |
| `last_active_utc` | `TEXT` | `NULL` | Updated on successful auth |
| `created_at_utc` | `TEXT` | `NOT NULL` | Creation timestamp |

- **Indexes:** `CREATE UNIQUE INDEX idx_users_email ON users(email);`

### 3.3 `api_keys` (Programmatic Access Keys)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `key_id` | `TEXT` | `PRIMARY KEY` | Unique key identifier |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(user_id) ON DELETE CASCADE` | Owning user |
| `label` | `TEXT` | `NOT NULL` | Descriptive label |
| `key_prefix` | `TEXT` | `NOT NULL` | First 8 chars for display (`vt_live_...`) |
| `key_hash_sha256` | `TEXT` | `NOT NULL`, `UNIQUE` | SHA-256 hash of bearer secret |
| `role` | `TEXT` | `NOT NULL`, `CHECK (role IN ('admin','auditor','contributor','model_authority','verifier'))` | Scoped role (`<= user.role`) |
| `status` | `TEXT` | `NOT NULL DEFAULT 'ACTIVE'`, `CHECK (status IN ('ACTIVE','REVOKED'))` | Revocation state |
| `last_used_utc` | `TEXT` | `NULL` | Last verified API request |
| `expires_at_utc` | `TEXT` | `NULL` | Optional expiration |
| `created_at_utc` | `TEXT` | `NOT NULL` | Creation timestamp |

- **Indexes:** `CREATE INDEX idx_api_keys_user ON api_keys(user_id);`

### 3.4 `datasets` & `dataset_samples`
- **`datasets`**:
  - `dataset_id` (`TEXT PK`), `name` (`TEXT NOT NULL`), `format` (`TEXT NOT NULL CHECK (format IN ('coco','yolo','imagefolder','manifest'))`), `content_digest_sha256` (`TEXT NOT NULL`), `images_only_digest_sha256` (`TEXT NOT NULL`), `total_samples` (`INTEGER NOT NULL CHECK (total_samples >= 0)`), `classes_json` (`TEXT NOT NULL`), `storage_relpath` (`TEXT NOT NULL`), `disposition` (`TEXT NOT NULL DEFAULT 'REVIEW' CHECK (disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE'))`), `risk_score` (`REAL NOT NULL DEFAULT 0.0`), `submitted_by_actor` (`TEXT REFERENCES actors(actor_id) ON DELETE RESTRICT`), `created_at_utc` (`TEXT NOT NULL`), `last_audited_at_utc` (`TEXT NULL`).
  - **Unique / Indexes:** `CREATE INDEX idx_datasets_digest ON datasets(content_digest_sha256);`
- **`dataset_samples`**:
  - `id` (`INTEGER PK AUTOINCREMENT`), `dataset_id` (`TEXT NOT NULL REFERENCES datasets(dataset_id) ON DELETE CASCADE`), `sample_id` (`TEXT NOT NULL`), `rel_path` (`TEXT NOT NULL`), `image_sha256` (`TEXT NOT NULL`), `image_phash` (`TEXT NULL`), `width` (`INTEGER NULL`), `height` (`INTEGER NULL`), `format_ext` (`TEXT NULL`), `declared_label` (`TEXT NULL`), `contributor_id` (`TEXT NULL`), `batch_id` (`TEXT NULL`), `quality_metrics_json` (`TEXT NOT NULL DEFAULT '{}'`), `anomaly_flag` (`TEXT NOT NULL DEFAULT 'CLEAN'`), `risk_score` (`REAL NOT NULL DEFAULT 0.0`).
  - **Unique / Indexes:** `UNIQUE(dataset_id, sample_id)`, `idx_samples_contrib(dataset_id, contributor_id)`, `idx_samples_batch(dataset_id, batch_id)`, `idx_samples_sha256(dataset_id, image_sha256)`.
  - **Deletion Rule:** Deleting a `dataset` cascades to its `dataset_samples`; restricted if referenced by non-deleted `audit_runs` unless archived/soft-deleted (`ON DELETE RESTRICT` on `audit_runs.dataset_id`).

### 3.5 `models_registry`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `model_id` | `TEXT` | `PRIMARY KEY` | Unique model ID |
| `name` | `TEXT` | `NOT NULL` | Human-readable model name |
| `version` | `TEXT` | `NOT NULL` | Semantic version |
| `format` | `TEXT` | `NOT NULL`, `CHECK (format IN ('onnx','safetensors','torchscript','pytorch_state_dict'))` | Primary: `'onnx'` |
| `file_sha256` | `TEXT` | `NOT NULL` | Actual uploaded artifact SHA-256 |
| `pinned_trusted_sha256` | `TEXT` | `NOT NULL` | Reference digest registered by authority |
| `weight_digest_sha256` | `TEXT` | `NULL` | Deterministic tensor/initializer digest (Tier >= 1) |
| `graph_hash_sha256` | `TEXT` | `NULL` | ONNX computational graph topology digest |
| `declared_access_tier` | `INTEGER` | `NOT NULL`, `CHECK (declared_access_tier IN (0,1,2))` | Granted audit visibility |
| `input_shape_json` | `TEXT` | `NOT NULL` | Input tensor spec |
| `output_classes` | `INTEGER` | `NOT NULL` | Number of output logits/classes |
| `fingerprint_json` | `TEXT` | `NOT NULL DEFAULT '{}'` | Golden probes & tensor stats summary |
| `storage_blob_sha256` | `TEXT` | `NOT NULL` | Blob store key |
| `status` | `TEXT` | `NOT NULL DEFAULT 'REVIEW'`, `CHECK (status IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE'))` | Current governance status |
| `registered_by_actor` | `TEXT` | `NOT NULL REFERENCES actors(actor_id) ON DELETE RESTRICT` | Model authority signer |
| `registered_at_utc` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

- **Unique / Indexes:** `UNIQUE(name, version)`, `CREATE INDEX idx_models_sha256 ON models_registry(file_sha256);`

### 3.6 `audit_runs` & `findings`
- **`audit_runs`**:
  - `run_id` (`TEXT PK`), `run_type` (`TEXT NOT NULL CHECK (run_type IN ('DATASET','MODEL','SHIFT','PROVENANCE','FULL'))`), `status` (`TEXT NOT NULL CHECK (status IN ('QUEUED','RUNNING','COMPLETED','FAILED','INTERRUPTED'))`), `dataset_id` (`TEXT NULL REFERENCES datasets(dataset_id) ON DELETE RESTRICT`), `model_id` (`TEXT NULL REFERENCES models_registry(model_id) ON DELETE RESTRICT`), `access_tier` (`INTEGER NULL CHECK (access_tier IN (0,1,2))`), `overall_disposition` (`TEXT NOT NULL CHECK (overall_disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE'))`), `risk_score` (`REAL NOT NULL DEFAULT 0.0`), `confidence` (`REAL NOT NULL DEFAULT 0.0`), `initiated_by_user` (`TEXT NULL REFERENCES users(user_id) ON DELETE SET NULL`), `error_message` (`TEXT NULL`), `started_at_utc` (`TEXT NOT NULL`), `completed_at_utc` (`TEXT NULL`).
  - **Indexes:** `idx_runs_dataset(dataset_id)`, `idx_runs_model(model_id)`, `idx_runs_status(status)`.
  - **Deletion Rule:** `ON DELETE RESTRICT` on `dataset_id` and `model_id` is reinforced in ORM via `passive_deletes="all"` so SQLAlchemy never nullifies FKs on audited assets.
- **`findings`**:
  - `finding_id` (`TEXT PK`), `run_id` (`TEXT NOT NULL REFERENCES audit_runs(run_id) ON DELETE CASCADE`), `module` (`TEXT NOT NULL CHECK (module IN ('DATASET','MODEL','INFERENCE','SHIFT','PROVENANCE','GOVERNANCE'))`), `detector_id` (`TEXT NOT NULL`), `attack_class` (`TEXT NOT NULL`), `asset_type` (`TEXT NOT NULL CHECK (asset_type IN ('sample','contributor','batch','dataset','model','receipt','shift'))`), `asset_ref` (`TEXT NOT NULL`), `contributor_id` (`TEXT NULL`), `batch_id` (`TEXT NULL`), `severity` (`TEXT NOT NULL CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL'))`), `disposition` (`TEXT NOT NULL CHECK (disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE'))`), `raw_score` (`REAL NOT NULL CHECK (raw_score >= 0.0 AND raw_score <= 1.0)`), `confidence` (`REAL NOT NULL CHECK (confidence >= 0.0 AND confidence <= 1.0)`), `reason` (`TEXT NOT NULL`), `evidence_json` (`TEXT NOT NULL`), `limitations_json` (`TEXT NOT NULL`), `unavailable_reason` (`TEXT NULL`), `created_at_utc` (`TEXT NOT NULL`).
  - **Indexes:** `idx_findings_run(run_id)`, `idx_findings_severity(severity)`, `idx_findings_contrib(contributor_id)`.

### 3.7 `reference_profiles` & `distribution_comparisons`
- **`reference_profiles`**:
  - `profile_id` (`TEXT PK`), `name` (`TEXT NOT NULL`), `dataset_id` (`TEXT NOT NULL REFERENCES datasets(dataset_id) ON DELETE RESTRICT`), `sample_count` (`INTEGER NOT NULL`), `profile_sha256` (`TEXT NOT NULL`), `summary_stats_json` (`TEXT NOT NULL`), `histograms_json` (`TEXT NOT NULL`), `embeddings_blob_sha256` (`TEXT NULL`), `created_by_user` (`TEXT NULL REFERENCES users(user_id) ON DELETE SET NULL`), `created_at_utc` (`TEXT NOT NULL`).
  - **Unique / Indexes:** `UNIQUE(name)`, `idx_profiles_dataset(dataset_id)`.
- **`distribution_comparisons`**:
  - `comparison_id` (`TEXT PK`), `run_id` (`TEXT NULL REFERENCES audit_runs(run_id) ON DELETE SET NULL`), `reference_profile_id` (`TEXT NOT NULL REFERENCES reference_profiles(profile_id) ON DELETE RESTRICT`), `target_dataset_id` (`TEXT NOT NULL REFERENCES datasets(dataset_id) ON DELETE RESTRICT`), `total_shift_score` (`REAL NOT NULL`), `mmd_statistic` (`REAL NULL`), `mmd_p_value` (`REAL NULL`), `classification` (`TEXT NOT NULL CHECK (classification IN ('NO_MATERIAL_SHIFT','OPERATIONAL_DRIFT','SUSPICIOUS_MANIPULATION'))`), `disposition` (`TEXT NOT NULL CHECK (disposition IN ('ACCEPT','REVIEW','QUARANTINE'))`), `metrics_json` (`TEXT NOT NULL`), `histograms_json` (`TEXT NOT NULL`), `disclaimer` (`TEXT NOT NULL`), `compared_at_utc` (`TEXT NOT NULL`).
  - **Indexes:** `idx_shift_ref_target(reference_profile_id, target_dataset_id)`.

### 3.8 `receipt_nonces` & `inference_receipts`
- **`receipt_nonces`** (Persistent Replay Guard):
  - `nonce` (`TEXT PK`), `receipt_id` (`TEXT NOT NULL UNIQUE`), `stream_id` (`TEXT NOT NULL`), `seq` (`INTEGER NOT NULL`), `binding_hash_sha256` (`TEXT NOT NULL UNIQUE`), `status` (`TEXT NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED','AUTHENTICATED','REPLAY_BLOCKED'))`), `verification_count` (`INTEGER NOT NULL DEFAULT 0`), `issued_at_utc` (`TEXT NOT NULL`), `authenticated_at_utc` (`TEXT NULL`).
  - **Unique Constraints:** `UNIQUE(stream_id, seq)` prevents sequence reuse or gaps per inference stream.
- **`inference_receipts`**:
  - `receipt_id` (`TEXT PK`), `stream_id` (`TEXT NOT NULL`), `seq` (`INTEGER NOT NULL`), `model_id` (`TEXT NOT NULL REFERENCES models_registry(model_id) ON DELETE RESTRICT`), `input_sha256` (`TEXT NOT NULL`), `input_phash` (`TEXT NULL`), `model_digest_sha256` (`TEXT NOT NULL`), `preproc_config_json` (`TEXT NOT NULL`), `preproc_config_hash` (`TEXT NOT NULL`), `inference_config_json` (`TEXT NOT NULL`), `inference_config_hash` (`TEXT NOT NULL`), `output_json` (`TEXT NOT NULL`), `output_sha256` (`TEXT NOT NULL`), `nonce` (`TEXT NOT NULL UNIQUE REFERENCES receipt_nonces(nonce) ON DELETE RESTRICT`), `prev_receipt_hash` (`TEXT NOT NULL`), `receipt_hash` (`TEXT NOT NULL UNIQUE`), `signer_actor_id` (`TEXT NOT NULL REFERENCES actors(actor_id) ON DELETE RESTRICT`), `signature_hex` (`TEXT NOT NULL`), `timestamp_utc` (`TEXT NOT NULL`).
  - **Unique / Indexes:** `UNIQUE(stream_id, seq)`, `idx_receipts_model(model_id)`, `idx_receipts_ts(timestamp_utc)`.

### 3.9 `lineage_nodes`, `lineage_edges` & `custody_records`
- **`lineage_nodes`**:
  - `node_id` (`TEXT PK`), `node_type` (`TEXT NOT NULL CHECK (node_type IN ('contributor','batch','dataset','model','inference','output'))`), `ref_id` (`TEXT NOT NULL`), `label` (`TEXT NOT NULL`), `disposition` (`TEXT NOT NULL CHECK (disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE'))`), `metadata_json` (`TEXT NOT NULL DEFAULT '{}'`), `created_at_utc` (`TEXT NOT NULL`).
  - **Unique:** `UNIQUE(node_type, ref_id)`.
- **`lineage_edges`**:
  - `edge_id` (`INTEGER PK AUTOINCREMENT`), `source_node_id` (`TEXT NOT NULL REFERENCES lineage_nodes(node_id) ON DELETE CASCADE`), `target_node_id` (`TEXT NOT NULL REFERENCES lineage_nodes(node_id) ON DELETE CASCADE`), `relation` (`TEXT NOT NULL CHECK (relation IN ('CONTAINS_BATCH','SUBMITTED_TO','TRAINED_ON','EVALUATED_WITH','PRODUCED_INFERENCE','DERIVED_FROM'))`), `created_at_utc` (`TEXT NOT NULL`).
  - **Unique / Indexes:** `UNIQUE(source_node_id, target_node_id, relation)`, `idx_edges_target(target_node_id)`.
- **`custody_records`**:
  - `record_id` (`TEXT PK`), `chain_id` (`TEXT NOT NULL`), `hop_index` (`INTEGER NOT NULL CHECK (hop_index >= 0)`), `asset_type` (`TEXT NOT NULL CHECK (asset_type IN ('dataset','model'))`), `asset_id` (`TEXT NOT NULL`), `stage` (`TEXT NOT NULL CHECK (stage IN ('data_collection','labelling','curation','training','deployment'))`), `actor_id` (`TEXT NOT NULL REFERENCES actors(actor_id) ON DELETE RESTRICT`), `input_digest` (`TEXT NOT NULL`), `output_digest` (`TEXT NOT NULL`), `description` (`TEXT NOT NULL`), `nonce` (`TEXT NOT NULL`), `prev_hash` (`TEXT NOT NULL`), `record_hash` (`TEXT NOT NULL UNIQUE`), `signature_hex` (`TEXT NOT NULL`), `timestamp_utc` (`TEXT NOT NULL`).
  - **Unique / Indexes:** `UNIQUE(chain_id, hop_index)`, `idx_custody_asset(asset_type, asset_id)`.

### 3.10 `ledger_blocks` & `merkle_checkpoints` (Append-Only Audit Log)
- **`ledger_blocks`**:
  - `block_index` (`INTEGER PK`), `timestamp_utc` (`TEXT NOT NULL`), `event_type` (`TEXT NOT NULL`), `asset_ref` (`TEXT NOT NULL`), `prev_hash` (`TEXT NOT NULL`), `payload_hash` (`TEXT NOT NULL`), `payload_json` (`TEXT NOT NULL`), `signer_actor_id` (`TEXT NOT NULL REFERENCES actors(actor_id) ON DELETE RESTRICT`), `signature_hex` (`TEXT NOT NULL`), `block_hash` (`TEXT NOT NULL UNIQUE`).
- **Immutability Triggers:**
  ```sql
  CREATE TRIGGER IF NOT EXISTS prevent_ledger_blocks_update
  BEFORE UPDATE ON ledger_blocks
  BEGIN
      SELECT RAISE(ABORT, 'ledger_blocks is append-only; UPDATE prohibited');
  END;

  CREATE TRIGGER IF NOT EXISTS prevent_ledger_blocks_delete
  BEFORE DELETE ON ledger_blocks
  BEGIN
      SELECT RAISE(ABORT, 'ledger_blocks is append-only; DELETE prohibited');
  END;
  ```
- **`merkle_checkpoints`**:
  - `checkpoint_id` (`TEXT PK`), `first_block_index` (`INTEGER NOT NULL REFERENCES ledger_blocks(block_index) ON DELETE RESTRICT`), `last_block_index` (`INTEGER NOT NULL REFERENCES ledger_blocks(block_index) ON DELETE RESTRICT`), `leaf_count` (`INTEGER NOT NULL CHECK (leaf_count >= 1)`), `merkle_root` (`TEXT NOT NULL`), `signed_by_actor_id` (`TEXT NOT NULL REFERENCES actors(actor_id) ON DELETE RESTRICT`), `signature_hex` (`TEXT NOT NULL`), `exported_at_utc` (`TEXT NOT NULL`), `CHECK (last_block_index >= first_block_index)`.

### 3.11 `reports` (Generated JSON / PDF Reports & Signed Trust Passports)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `report_id` | `TEXT` | `PRIMARY KEY` | Report ID (`rpt-...`) |
| `run_id` | `TEXT` | `NOT NULL REFERENCES audit_runs(run_id) ON DELETE RESTRICT` | Source audit run |
| `title` | `TEXT` | `NOT NULL` | Human-readable title |
| `overall_disposition` | `TEXT` | `NOT NULL CHECK (overall_disposition IN ('ACCEPT','REVIEW','QUARANTINE'))` | Governance recommendation |
| `passport_id` | `TEXT` | `NOT NULL UNIQUE` | Linked Trust Passport ID |
| `passport_json` | `TEXT` | `NOT NULL` | Canonical JSON report + passport payload |
| `passport_sha256` | `TEXT` | `NOT NULL` | Digest of canonical payload |
| `signer_actor_id` | `TEXT` | `NOT NULL REFERENCES actors(actor_id) ON DELETE RESTRICT` | Node/auditor signer |
| `signature_hex` | `TEXT` | `NOT NULL` | Ed25519 signature over `passport_sha256` |
| `pdf_blob_sha256` | `TEXT` | `NULL` | Stored PDF artifact digest |
| `created_at_utc` | `TEXT` | `NOT NULL` | Generation timestamp |
