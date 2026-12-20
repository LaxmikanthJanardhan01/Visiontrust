"""Tests for Phase 3 SQLAlchemy models, Alembic migrations, relationships, constraints, and WAL persistence."""

from __future__ import annotations

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, inspect, text
from sqlalchemy.exc import IntegrityError, OperationalError

from app.core.config import Settings
from app.core.database import create_db_engine, create_session_factory, transaction_scope
from app.main import create_app
from app.models import (
    Actor,
    ApiKey,
    AuditRun,
    CustodyRecord,
    Dataset,
    DatasetSample,
    DistributionComparison,
    Finding,
    InferenceReceipt,
    LedgerBlock,
    LineageEdge,
    LineageNode,
    MerkleCheckpoint,
    ReceiptNonce,
    ReferenceProfile,
    RegisteredModel,
    Report,
    User,
)
from app.repositories import (
    ActorRepository,
    AuditRepository,
    CustodyRepository,
    DatasetRepository,
    InferenceRepository,
    LedgerRepository,
    LineageRepository,
    ModelRepository,
    UserRepository,
)

EXPECTED_TABLES = {
    "actors",
    "users",
    "api_keys",
    "datasets",
    "dataset_samples",
    "models_registry",
    "audit_runs",
    "findings",
    "reference_profiles",
    "distribution_comparisons",
    "receipt_nonces",
    "inference_receipts",
    "lineage_nodes",
    "lineage_edges",
    "custody_records",
    "ledger_blocks",
    "merkle_checkpoints",
    "reports",
}


def _run_alembic_upgrade(db_url: str, monkeypatch: pytest.MonkeyPatch) -> None:
    backend_root = Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VISIONTRUST_DATABASE_URL", db_url)
    # Clear cached settings so Alembic env.py reads the test database URL
    from app.core.config import get_settings

    get_settings.cache_clear()
    cfg = Config(str(backend_root / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_root / "migrations"))
    command.upgrade(cfg, "head")
    get_settings.cache_clear()


@pytest.fixture()
def migrated_engine(temp_settings: Settings, monkeypatch: pytest.MonkeyPatch) -> Engine:
    _run_alembic_upgrade(temp_settings.database_url, monkeypatch)
    engine = create_db_engine(temp_settings)
    try:
        yield engine
    finally:
        engine.dispose()


def test_alembic_creates_all_tables_and_wal_mode(migrated_engine: Engine) -> None:
    insp = inspect(migrated_engine)
    table_names = set(insp.get_table_names())
    assert EXPECTED_TABLES.issubset(table_names)
    assert "alembic_version" in table_names

    with migrated_engine.connect() as conn:
        mode = conn.execute(text("PRAGMA journal_mode;")).scalar_one()
        fk = conn.execute(text("PRAGMA foreign_keys;")).scalar_one()
        assert str(mode).lower() == "wal"
        assert fk == 1


def test_relationships_persistence_and_cascade_rules(migrated_engine: Engine) -> None:
    sf = create_session_factory(migrated_engine)

    with transaction_scope(sf) as session:
        actor = ActorRepository(session).add(
            Actor(
                actor_id="act-01",
                organization="VISIONTRUST Node",
                role="admin",
                public_key_pem="-----BEGIN PUBLIC KEY-----\nTEST\n-----END PUBLIC KEY-----",
                public_key_sha256="a" * 64,
            )
        )
        user = UserRepository(session).add(
            User(
                user_id="usr-01",
                actor_id=actor.actor_id,
                name="Auditor One",
                email="auditor@example.local",
                password_hash="pbkdf2$test",
                role="auditor",
            )
        )
        session.add(
            ApiKey(
                key_id="key-01",
                user_id=user.user_id,
                label="CLI Key",
                key_prefix="vt_live_",
                key_hash_sha256="b" * 64,
                role="auditor",
            )
        )

        ds_repo = DatasetRepository(session)
        ds = ds_repo.add(
            Dataset(
                dataset_id="ds-01",
                name="synthetic-sample-set",
                format="imagefolder",
                content_digest_sha256="c" * 64,
                images_only_digest_sha256="d" * 64,
                total_samples=1,
                classes_json='["clean"]',
                storage_relpath="datasets/ds-01",
                submitted_by_actor=actor.actor_id,
            )
        )
        ds_repo.add_sample(
            DatasetSample(
                dataset_id=ds.dataset_id,
                sample_id="smp-01",
                rel_path="images/img1.png",
                image_sha256="e" * 64,
                declared_label="clean",
            )
        )

        model = ModelRepository(session).add(
            RegisteredModel(
                model_id="mdl-01",
                name="mobilenet-demo",
                version="1.0.0",
                format="onnx",
                file_sha256="f" * 64,
                pinned_trusted_sha256="f" * 64,
                declared_access_tier=1,
                storage_blob_sha256="f" * 64,
                registered_by_actor=actor.actor_id,
            )
        )

        nonce = ReceiptNonce(
            nonce="nonce-001",
            receipt_id="rcp-001",
            stream_id="cam-01",
            seq=1,
            binding_hash_sha256="1" * 64,
        )
        receipt = InferenceReceipt(
            receipt_id="rcp-001",
            stream_id="cam-01",
            seq=1,
            model_id=model.model_id,
            input_sha256="2" * 64,
            model_digest_sha256=model.file_sha256,
            preproc_config_json="{}",
            preproc_config_hash="3" * 64,
            inference_config_json="{}",
            inference_config_hash="4" * 64,
            output_json="[]",
            output_sha256="5" * 64,
            nonce=nonce.nonce,
            prev_receipt_hash="0" * 64,
            receipt_hash="6" * 64,
            signer_actor_id=actor.actor_id,
            signature_hex="7" * 128,
        )
        inf_repo = InferenceRepository(session)
        inf_repo.add_nonce(nonce)
        inf_repo.add_receipt(receipt)

        lineage_repo = LineageRepository(session)
        n1 = lineage_repo.add_node(
            LineageNode(node_id="node-ds-01", node_type="dataset", ref_id="ds-01", label="Dataset 01")
        )
        n2 = lineage_repo.add_node(
            LineageNode(node_id="node-mdl-01", node_type="model", ref_id="mdl-01", label="Model 01")
        )
        lineage_repo.add_edge(
            LineageEdge(source_node_id=n1.node_id, target_node_id=n2.node_id, relation="TRAINED_ON")
        )

        CustodyRepository(session).add_record(
            CustodyRecord(
                record_id="cust-01",
                chain_id="chain-01",
                hop_index=0,
                asset_type="dataset",
                asset_id="ds-01",
                stage="data_collection",
                actor_id=actor.actor_id,
                input_digest="8" * 64,
                output_digest="9" * 64,
                description="Initial collection",
                nonce="c-nonce-1",
                prev_hash="0" * 64,
                record_hash="a1" * 32,
                signature_hex="b1" * 64,
            )
        )

        audit_repo = AuditRepository(session)
        run = audit_repo.add_run(
            AuditRun(
                run_id="run-01",
                run_type="DATASET",
                status="COMPLETED",
                dataset_id=ds.dataset_id,
                model_id=model.model_id,
                access_tier=1,
                overall_disposition="REVIEW",
                risk_score=0.25,
                confidence=0.8,
                initiated_by_user=user.user_id,
            )
        )
        audit_repo.add_finding(
            Finding(
                finding_id="find-01",
                run_id=run.run_id,
                module="DATASET",
                detector_id="ExactDuplicate",
                attack_class="duplicate",
                asset_type="sample",
                asset_ref="smp-01",
                severity="LOW",
                disposition="REVIEW",
                raw_score=0.2,
                confidence=0.9,
                reason="Test finding",
            )
        )

        # Persist shift profile, comparison, report, and an unaudited dataset for cascade check
        prof = ReferenceProfile(
            profile_id="prof-01",
            name="baseline-profile",
            dataset_id=ds.dataset_id,
            sample_count=1,
            profile_sha256="p" * 64,
        )
        session.add(prof)
        session.add(
            DistributionComparison(
                comparison_id="cmp-01",
                run_id=run.run_id,
                reference_profile_id=prof.profile_id,
                target_dataset_id=ds.dataset_id,
                total_shift_score=0.05,
                classification="NO_MATERIAL_SHIFT",
                disposition="ACCEPT",
                disclaimer="Statistical shift only; not confirmed failure.",
            )
        )
        session.add(
            Report(
                report_id="rpt-01",
                run_id=run.run_id,
                title="Initial Persistence Report",
                overall_disposition="REVIEW",
                passport_id="psp-01",
                passport_json='{"passport_id":"psp-01"}',
                passport_sha256="r" * 64,
                signer_actor_id=actor.actor_id,
                signature_hex="s" * 128,
            )
        )
        ds_ephem = ds_repo.add(
            Dataset(
                dataset_id="ds-ephem",
                name="ephemeral-set",
                format="manifest",
                content_digest_sha256="e1" * 32,
                images_only_digest_sha256="e2" * 32,
                total_samples=1,
                storage_relpath="datasets/ds-ephem",
            )
        )
        ds_repo.add_sample(
            DatasetSample(
                dataset_id=ds_ephem.dataset_id,
                sample_id="smp-ephem",
                rel_path="images/tmp.png",
                image_sha256="e3" * 32,
            )
        )

    # Verify cascade delete on User -> ApiKey, Dataset -> DatasetSample (unaudited), LineageNode -> Edge
    with transaction_scope(sf) as session:
        user_obj = UserRepository(session).get("usr-01")
        assert user_obj is not None
        session.delete(user_obj)

        ds_ephem_obj = DatasetRepository(session).get("ds-ephem")
        assert ds_ephem_obj is not None
        session.delete(ds_ephem_obj)

        node_obj = LineageRepository(session).get_node("node-ds-01")
        assert node_obj is not None
        session.delete(node_obj)

    with transaction_scope(sf) as session:
        assert session.get(ApiKey, "key-01") is None
        assert DatasetRepository(session).list_samples("ds-ephem") == []
        assert LineageRepository(session).list_edges_from("node-ds-01") == []
        assert session.get(Report, "rpt-01") is not None
        run_obj = AuditRepository(session).get_run("run-01")
        assert run_obj is not None
        assert run_obj.initiated_by_user is None  # SET NULL worked

    with pytest.raises(IntegrityError):
        with transaction_scope(sf) as session:
            ds_obj = DatasetRepository(session).get("ds-01")
            assert ds_obj is not None
            session.delete(ds_obj)

    # AuditRun cannot be deleted while referenced by Report (ON DELETE RESTRICT)
    with pytest.raises(IntegrityError):
        with transaction_scope(sf) as session:
            run_obj = AuditRepository(session).get_run("run-01")
            assert run_obj is not None
            session.delete(run_obj)


def test_constraints_reject_invalid_values_and_duplicates(migrated_engine: Engine) -> None:
    sf = create_session_factory(migrated_engine)

    with transaction_scope(sf) as session:
        ActorRepository(session).add(
            Actor(
                actor_id="act-const",
                organization="Org",
                role="verifier",
                public_key_pem="PEM",
                public_key_sha256="c1" * 32,
            )
        )

    # Duplicate stream_id + seq on receipt_nonces rejected
    with transaction_scope(sf) as session:
        InferenceRepository(session).add_nonce(
            ReceiptNonce(
                nonce="n-1",
                receipt_id="r-1",
                stream_id="s-1",
                seq=1,
                binding_hash_sha256="d1" * 32,
            )
        )
    with pytest.raises(IntegrityError):
        with transaction_scope(sf) as session:
            InferenceRepository(session).add_nonce(
                ReceiptNonce(
                    nonce="n-2",
                    receipt_id="r-2",
                    stream_id="s-1",
                    seq=1,
                    binding_hash_sha256="d2" * 32,
                )
            )

    # Invalid role violates CHECK constraint
    with pytest.raises(IntegrityError):
        with transaction_scope(sf) as session:
            ActorRepository(session).add(
                Actor(
                    actor_id="act-bad-role",
                    organization="Org",
                    role="superuser",
                    public_key_pem="PEM2",
                    public_key_sha256="e1" * 32,
                )
            )

    # Transaction rollback rolls back earlier inserts in the same scope
    with pytest.raises(IntegrityError):
        with transaction_scope(sf) as session:
            DatasetRepository(session).add(
                Dataset(
                    dataset_id="ds-rollback",
                    name="rollback-test",
                    format="manifest",
                    content_digest_sha256="f1" * 32,
                    images_only_digest_sha256="f2" * 32,
                    total_samples=0,
                    storage_relpath="datasets/ds-rollback",
                )
            )
            # Trigger FK failure inside same transaction
            session.add(
                Finding(
                    finding_id="f-bad",
                    run_id="non-existent-run",
                    module="DATASET",
                    detector_id="det",
                    attack_class="cls",
                    asset_type="dataset",
                    asset_ref="ds-rollback",
                    severity="LOW",
                    disposition="REVIEW",
                    raw_score=0.1,
                    confidence=0.1,
                    reason="bad fk",
                )
            )
    with transaction_scope(sf) as session:
        assert DatasetRepository(session).get("ds-rollback") is None


def test_ledger_append_only_triggers_and_merkle_constraints(migrated_engine: Engine) -> None:
    sf = create_session_factory(migrated_engine)
    with transaction_scope(sf) as session:
        ActorRepository(session).add(
            Actor(
                actor_id="act-ledger",
                organization="Org",
                role="admin",
                public_key_pem="PEM",
                public_key_sha256="91" * 32,
            )
        )
        ledger = LedgerRepository(session)
        ledger.append_block(
            LedgerBlock(
                block_index=0,
                event_type="GENESIS",
                asset_ref="system",
                prev_hash="0" * 64,
                payload_hash="11" * 32,
                payload_json="{}",
                signer_actor_id="act-ledger",
                signature_hex="22" * 64,
                block_hash="33" * 32,
            )
        )
        ledger.add_checkpoint(
            MerkleCheckpoint(
                checkpoint_id="ckpt-01",
                first_block_index=0,
                last_block_index=0,
                leaf_count=1,
                merkle_root="33" * 32,
                signed_by_actor_id="act-ledger",
                signature_hex="44" * 64,
            )
        )

    # SQLite triggers block UPDATE and DELETE on ledger_blocks
    with pytest.raises((IntegrityError, OperationalError)) as exc_upd:
        with migrated_engine.begin() as conn:
            conn.execute(text("UPDATE ledger_blocks SET event_type = 'TAMPERED' WHERE block_index = 0"))
    assert "append-only" in str(exc_upd.value)

    with pytest.raises((IntegrityError, OperationalError)) as exc_del:
        with migrated_engine.begin() as conn:
            conn.execute(text("DELETE FROM ledger_blocks WHERE block_index = 0"))
    assert "append-only" in str(exc_del.value)

    # Invalid Merkle checkpoint range (last < first) blocked by CHECK constraint
    with pytest.raises(IntegrityError):
        with transaction_scope(sf) as session:
            LedgerRepository(session).add_checkpoint(
                MerkleCheckpoint(
                    checkpoint_id="ckpt-bad",
                    first_block_index=0,
                    last_block_index=-1,
                    leaf_count=1,
                    merkle_root="55" * 32,
                    signed_by_actor_id="act-ledger",
                    signature_hex="66" * 64,
                )
            )


def test_app_startup_recovers_stale_audit_runs(
    temp_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    _run_alembic_upgrade(temp_settings.database_url, monkeypatch)
    engine = create_db_engine(temp_settings)
    sf = create_session_factory(engine)
    with transaction_scope(sf) as session:
        repo = AuditRepository(session)
        repo.add_run(AuditRun(run_id="run-stale-q", run_type="DATASET", status="QUEUED"))
        repo.add_run(AuditRun(run_id="run-stale-r", run_type="MODEL", status="RUNNING"))
        repo.add_run(
            AuditRun(
                run_id="run-done",
                run_type="MODEL",
                status="COMPLETED",
                overall_disposition="ACCEPT",
            )
        )
    engine.dispose()

    app = create_app(settings_override=temp_settings)
    with TestClient(app) as client:
        resp = client.get("/api/v1/health")
        assert resp.status_code == 200

    verify_engine = create_db_engine(temp_settings)
    try:
        with transaction_scope(create_session_factory(verify_engine)) as session:
            repo = AuditRepository(session)
            q_run = repo.get_run("run-stale-q")
            r_run = repo.get_run("run-stale-r")
            done_run = repo.get_run("run-done")
            assert q_run is not None and q_run.status == "INTERRUPTED"
            assert r_run is not None and r_run.status == "INTERRUPTED"
            assert done_run is not None and done_run.status == "COMPLETED"
    finally:
        verify_engine.dispose()
