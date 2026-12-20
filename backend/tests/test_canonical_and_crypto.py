"""Tests for canonical JSON determinism, cryptographic signing, pinning, and safeguards."""

from __future__ import annotations

import math
import socket
import threading
import time

import pytest

from app.core.access_tier import AccessTier, evaluate_check_availability
from app.core.exceptions import CanonicalizationError, OfflineViolationError, QueueFullError
from app.core.offline import disable_offline_strict_mode, enable_offline_strict_mode
from app.security.crypto import (
    generate_ed25519_keypair,
    public_key_fingerprint,
    sign_canonical,
    verify_canonical_pinned,
)
from app.utils.canonical import (
    build_domain_signing_input,
    canonical_json_str,
    canonical_sha256_hex,
)
from app.workers.executor import BoundedJobExecutor, JobRecord, JobStatus


def test_canonical_json_is_key_order_independent_and_normalizes_negative_zero() -> None:
    payload_a = {"b": 1, "a": [-0.0, {"z": "val", "m": 2}]}
    payload_b = {"a": [0.0, {"m": 2, "z": "val"}], "b": 1}

    assert canonical_json_str(payload_a) == canonical_json_str(payload_b)
    assert canonical_sha256_hex(payload_a) == canonical_sha256_hex(payload_b)
    assert canonical_json_str(payload_a) == '{"a":[0.0,{"m":2,"z":"val"}],"b":1}'


def test_canonical_json_rejects_non_finite_floats() -> None:
    with pytest.raises(CanonicalizationError):
        canonical_json_str({"score": math.nan})
    with pytest.raises(CanonicalizationError):
        canonical_json_str({"score": math.inf})


def test_domain_separated_signing_and_pinned_verification() -> None:
    keypair = generate_ed25519_keypair()
    other_keypair = generate_ed25519_keypair()
    assert public_key_fingerprint(keypair.public_key_pem) == keypair.public_key_sha256

    payload = {"receipt_id": "rcp-001", "seq": 1, "model_sha256": "abc123"}
    sig = sign_canonical("INFERENCE_RECEIPT", payload, keypair.private_key_pem)

    assert verify_canonical_pinned(
        domain="INFERENCE_RECEIPT",
        payload={"seq": 1, "model_sha256": "abc123", "receipt_id": "rcp-001"},
        signature_hex=sig,
        pinned_public_key_pem=keypair.public_key_pem,
        expected_fingerprint=keypair.public_key_sha256,
        key_status="ACTIVE",
    )

    # Tampered payload fails
    assert not verify_canonical_pinned(
        domain="INFERENCE_RECEIPT",
        payload={"receipt_id": "rcp-001", "seq": 2, "model_sha256": "abc123"},
        signature_hex=sig,
        pinned_public_key_pem=keypair.public_key_pem,
    )

    # Cross-domain replay fails
    assert (
        build_domain_signing_input("INFERENCE_RECEIPT", payload)
        != build_domain_signing_input("TRUST_PASSPORT", payload)
    )
    assert not verify_canonical_pinned(
        domain="TRUST_PASSPORT",
        payload=payload,
        signature_hex=sig,
        pinned_public_key_pem=keypair.public_key_pem,
    )

    # Wrong pinned public key & revoked key fail
    assert not verify_canonical_pinned(
        domain="INFERENCE_RECEIPT",
        payload=payload,
        signature_hex=sig,
        pinned_public_key_pem=other_keypair.public_key_pem,
    )
    assert not verify_canonical_pinned(
        domain="INFERENCE_RECEIPT",
        payload=payload,
        signature_hex=sig,
        pinned_public_key_pem=keypair.public_key_pem,
        key_status="REVOKED",
    )


def test_bounded_executor_enforces_queue_cap_and_startup_recovery() -> None:
    gate = threading.Event()
    executor = BoundedJobExecutor(max_workers=1, max_queued_jobs=1)
    try:
        # 1 running + 1 queued = capacity 2
        job1_id, f1 = executor.submit("slow-1", lambda: gate.wait(timeout=2.0))
        job2_id, f2 = executor.submit("slow-2", lambda: "done")
        with pytest.raises(QueueFullError):
            executor.submit("overflow-3", lambda: "rejected")

        gate.set()
        assert f1.result(timeout=3) is True
        assert f2.result(timeout=3) == "done"

        # Wait briefly for wrapper finally status update
        time.sleep(0.05)
        assert executor.get_job(job1_id).status == JobStatus.COMPLETED  # type: ignore[union-attr]
        assert executor.get_job(job2_id).status == JobStatus.COMPLETED  # type: ignore[union-attr]

        stale = [
            JobRecord(job_id="job_stale_1", job_name="audit", status=JobStatus.RUNNING),
            JobRecord(job_id="job_stale_2", job_name="audit", status=JobStatus.QUEUED),
        ]
        recovered = executor.recover_interrupted_jobs(stale)
        assert len(recovered) == 2
        assert all(rec.status == JobStatus.INTERRUPTED for rec in recovered)
    finally:
        gate.set()
        executor.shutdown(wait=True)


def test_access_tier_returns_explicit_unavailable_reasons() -> None:
    tier0_sha = evaluate_check_availability(declared_tier=AccessTier.BLACK_BOX, check_name="file_sha256")
    assert tier0_sha["available"] is True
    assert tier0_sha["status"] == "AVAILABLE"

    tier0_weights = evaluate_check_availability(declared_tier=AccessTier.BLACK_BOX, check_name="weight_digest")
    assert tier0_weights["available"] is False
    assert tier0_weights["status"] == "UNAVAILABLE"
    assert tier0_weights["code"] == "INSUFFICIENT_ACCESS_TIER"
    assert "AccessTier 1" in str(tier0_weights["reason"])


def test_offline_socket_guard_blocks_external_connections() -> None:
    enable_offline_strict_mode()
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            with pytest.raises(OfflineViolationError):
                sock.connect(("8.8.8.8", 443))
        finally:
            sock.close()
    finally:
        disable_offline_strict_mode()
