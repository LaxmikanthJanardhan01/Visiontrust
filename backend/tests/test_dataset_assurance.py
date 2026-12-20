"""Comprehensive unit and API integration tests for Phase 4 Dataset Assurance Engine."""

from __future__ import annotations

import io
import json
import time
import zipfile
from pathlib import Path

import numpy as np
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.core.config import Settings, get_settings
from app.services.dataset_service import DatasetService


def _make_image_bytes(
    *,
    fmt: str = "PNG",
    size: tuple[int, int] = (64, 64),
    bg_rgb: tuple[int, int, int] = (120, 125, 130),
    pattern: bool = True,
    seed: int = 0,
) -> bytes:
    img = Image.new("RGB", size, bg_rgb)
    if pattern:
        draw = ImageDraw.Draw(img)
        rng = np.random.default_rng(seed)
        for _ in range(12):
            x0, y0 = int(rng.integers(0, max(1, size[0] - 10))), int(rng.integers(0, max(1, size[1] - 10)))
            x1, y1 = min(size[0] - 1, x0 + int(rng.integers(5, 22))), min(size[1] - 1, y0 + int(rng.integers(5, 22)))
            color = tuple(int(c) for c in rng.integers(30, 230, size=3))
            draw.rectangle([x0, y0, x1, y1], fill=color, outline=(20, 20, 20))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


def _build_zip_bytes(entries: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for arcname, content in entries.items():
            zf.writestr(arcname, content)
    return buf.getvalue()


@pytest.fixture()
def dataset_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_file = tmp_path / "phase4_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("VISIONTRUST_DATABASE_URL", db_url)
    get_settings.cache_clear()

    backend_root = Path(__file__).resolve().parents[1]
    cfg = Config(str(backend_root / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_root / "migrations"))
    command.upgrade(cfg, "head")
    get_settings.cache_clear()

    settings = Settings(
        env="test",
        debug=True,
        database_url=db_url,
        data_dir=tmp_path / "data",
        secrets_dir=tmp_path / "secrets",
        offline_strict=True,
        max_upload_mb=5,
        max_worker_threads=2,
        max_queued_jobs=4,
    )
    from app.main import create_app

    app = create_app(settings_override=settings)
    with TestClient(app) as client:
        yield client


def test_upload_supports_png_jpg_webp_manifest_and_post_ingest_tamper_detection(
    dataset_client: TestClient,
) -> None:
    zip_bytes = _build_zip_bytes(
        {
            "stop_sign/sample_a.png": _make_image_bytes(fmt="PNG", seed=1),
            "stop_sign/sample_b.jpg": _make_image_bytes(fmt="JPEG", seed=2),
            "speed_limit/sample_c.jpeg": _make_image_bytes(fmt="JPEG", seed=3),
            "speed_limit/sample_d.webp": _make_image_bytes(fmt="WEBP", seed=4),
        }
    )
    resp = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "road-signs-clean", "format": "imagefolder"},
        files={"file": ("signs.zip", zip_bytes, "application/zip")},
    )
    assert resp.status_code == 201
    ds = resp.json()
    dataset_id = ds["dataset_id"]
    assert ds["total_samples"] == 4
    assert ds["classes"] == ["speed_limit", "stop_sign"]
    assert len(ds["content_digest_sha256"]) == 64

    # Manifest check immediately after upload is intact
    manifest_resp = dataset_client.get(f"/api/v1/datasets/{dataset_id}/manifest")
    assert manifest_resp.status_code == 200
    manifest_body = manifest_resp.json()
    assert manifest_body["integrity"]["intact"] is True
    assert manifest_body["integrity"]["manifest_digest_matches"] is True

    # Run synchronous audit -> clean images produce ACCEPT
    audit_resp = dataset_client.post(
        f"/api/v1/datasets/{dataset_id}/audit",
        json={"access_tier": 1, "sync": True},
    )
    assert audit_resp.status_code == 200
    audit_data = audit_resp.json()
    assert audit_data["status"] == "COMPLETED"
    assert audit_data["overall_disposition"] == "ACCEPT"

    # Fetch validated image stream with nosniff headers
    samples_resp = dataset_client.get(f"/api/v1/datasets/{dataset_id}/samples")
    assert samples_resp.status_code == 200
    first_sample = samples_resp.json()["items"][0]
    img_resp = dataset_client.get(
        f"/api/v1/datasets/{dataset_id}/samples/{first_sample['sample_id']}/image"
    )
    assert img_resp.status_code == 200
    assert img_resp.headers["x-content-type-options"] == "nosniff"
    assert img_resp.headers["cache-control"] == "no-store"

    # Simulate silent modification of a file on disk after ingestion -> detected by manifest + audit
    data_dir = Path(dataset_client.app.state.settings.data_dir)
    target_disk_file = data_dir / "datasets" / dataset_id / "files" / first_sample["rel_path"]
    target_disk_file.write_bytes(_make_image_bytes(fmt="PNG", seed=999))

    tampered_manifest = dataset_client.get(f"/api/v1/datasets/{dataset_id}/manifest").json()
    assert tampered_manifest["integrity"]["intact"] is False
    assert len(tampered_manifest["integrity"]["modified_files"]) == 1

    tampered_audit = dataset_client.post(
        f"/api/v1/datasets/{dataset_id}/audit",
        json={"access_tier": 1, "sync": True},
    ).json()
    assert tampered_audit["overall_disposition"] == "QUARANTINE"
    assert any(f["detector_id"] == "ManifestIntegrity" for f in tampered_audit["findings"])

    # Referenced audited dataset cannot be deleted (409)
    del_resp = dataset_client.delete(f"/api/v1/datasets/{dataset_id}")
    assert del_resp.status_code == 409
    assert del_resp.json()["error"]["code"] == "DATASET_REFERENCED"


def test_security_rejects_path_traversal_executables_spoofed_zip_and_oversized_uploads(
    dataset_client: TestClient,
) -> None:
    # 1. Non-ZIP / fake extension
    r1 = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "bad-ext", "format": "imagefolder"},
        files={"file": ("malware.exe", b"MZ\x90\x00not_a_zip", "application/octet-stream")},
    )
    assert r1.status_code == 400
    assert r1.json()["error"]["code"] == "UNSUPPORTED_UPLOAD_TYPE"

    # 2. Spoofed .zip magic bytes
    r2 = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "fake-zip", "format": "imagefolder"},
        files={"file": ("fake.zip", b"#!/bin/sh\nrm -rf /\n", "application/zip")},
    )
    assert r2.status_code == 400
    assert r2.json()["error"]["code"] == "INVALID_ARCHIVE_SIGNATURE"

    # 3. Zip Slip traversal inside valid ZIP
    slip_zip = _build_zip_bytes({"../../evil/pwn.png": _make_image_bytes(seed=1)})
    r3 = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "slip", "format": "imagefolder"},
        files={"file": ("slip.zip", slip_zip, "application/zip")},
    )
    assert r3.status_code == 400
    assert r3.json()["error"]["code"] == "PATH_TRAVERSAL_BLOCKED"

    # 4. Executable payload inside dataset archive
    exec_zip = _build_zip_bytes(
        {
            "cls_a/ok.png": _make_image_bytes(seed=1),
            "cls_a/exploit.py": b"import os; os.system('id')",
        }
    )
    r4 = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "exec-in-zip", "format": "imagefolder"},
        files={"file": ("exec.zip", exec_zip, "application/zip")},
    )
    assert r4.status_code == 400
    assert r4.json()["error"]["code"] == "UNSAFE_ARCHIVE_MEMBER"

    # 5. Unsupported non-image file inside archive
    bad_ext_zip = _build_zip_bytes(
        {
            "cls_a/ok.png": _make_image_bytes(seed=1),
            "cls_a/blob.bin": b"\x00\x01\x02\x03",
        }
    )
    r5 = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "unsupported-member", "format": "imagefolder"},
        files={"file": ("bad_member.zip", bad_ext_zip, "application/zip")},
    )
    assert r5.status_code == 400
    assert r5.json()["error"]["code"] == "UNSUPPORTED_FILE_TYPE"


def test_corrupt_image_exact_duplicates_near_duplicates_and_anomalies(
    dataset_client: TestClient,
) -> None:
    base_png = _make_image_bytes(fmt="PNG", size=(96, 96), seed=42)
    # Create near-duplicate by flipping only a few pixels in the bottom-right corner
    base_img = Image.open(io.BytesIO(base_png)).convert("RGB")
    near_img = base_img.copy()
    near_img.putpixel((95, 95), (255, 0, 0))
    near_buf = io.BytesIO()
    near_img.save(near_buf, format="PNG")
    near_png = near_buf.getvalue()

    # Extreme dark / constant outlier image
    dark_outlier = _make_image_bytes(fmt="PNG", size=(96, 96), bg_rgb=(1, 1, 1), pattern=False)

    # Normal diverse baseline images so MAD outlier baseline works cleanly
    entries: dict[str, bytes] = {
        "cat/exact_1.png": base_png,
        "dog/exact_2_conflict.png": base_png,  # Exact duplicate with different label!
        "cat/near_dup.png": near_png,
        "cat/dark_outlier.png": dark_outlier,
        "cat/corrupt_spoofed.png": b"\x89PNG\r\n\x1a\nCORRUPTED_BYTES_NOT_A_REAL_PNG",
        "dog/clean_1.png": _make_image_bytes(fmt="PNG", size=(96, 96), seed=10),
        "dog/clean_2.png": _make_image_bytes(fmt="PNG", size=(96, 96), seed=11),
        "cat/clean_3.png": _make_image_bytes(fmt="PNG", size=(96, 96), seed=12),
        "dog/clean_4.png": _make_image_bytes(fmt="PNG", size=(96, 96), seed=13),
    }
    contrib_csv = (
        "rel_path,contributor_id,batch_id\n"
        "cat/dark_outlier.png,contrib-bob,batch-02\n"
        "cat/corrupt_spoofed.png,contrib-bob,batch-02\n"
        "dog/exact_2_conflict.png,contrib-bob,batch-02\n"
        "dog/clean_1.png,contrib-alice,batch-01\n"
    ).encode("utf-8")

    zip_bytes = _build_zip_bytes(entries)
    up = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "mixed-anomalies", "format": "imagefolder"},
        files={
            "file": ("mixed.zip", zip_bytes, "application/zip"),
            "contributors_csv": ("contributors.csv", contrib_csv, "text/csv"),
        },
    )
    assert up.status_code == 201
    dataset_id = up.json()["dataset_id"]

    audit = dataset_client.post(
        f"/api/v1/datasets/{dataset_id}/audit",
        json={"access_tier": 1, "sync": True},
    )
    assert audit.status_code == 200
    body = audit.json()
    assert body["overall_disposition"] == "QUARANTINE"  # Triggered by corrupt image

    detectors_seen = {f["detector_id"] for f in body["findings"]}
    assert "ImageValidation" in detectors_seen
    assert "ExactDuplicate" in detectors_seen
    assert "NearDuplicate" in detectors_seen
    assert "QualityAnomaly" in detectors_seen
    assert "ContributorConcentration" in detectors_seen

    # Verify ExactDuplicate caught cross-label conflict
    exact_findings = [f for f in body["findings"] if f["detector_id"] == "ExactDuplicate"]
    assert exact_findings[0]["attack_class"] == "exact_duplicate_label_conflict"
    assert exact_findings[0]["severity"] == "HIGH"

    # Verify NearDuplicate stays REVIEW (never confirmed malicious poisoning)
    near_findings = [f for f in body["findings"] if f["detector_id"] == "NearDuplicate"]
    assert all(f["disposition"] == "REVIEW" for f in near_findings)
    assert "not" in near_findings[0]["limitations"][0].lower()

    # Check findings filter API & detail endpoint
    f_filtered = dataset_client.get(
        f"/api/v1/datasets/{dataset_id}/findings?detector_id=ImageValidation"
    ).json()
    assert f_filtered["total"] == 1

    detail = dataset_client.get(f"/api/v1/datasets/{dataset_id}").json()
    assert len(detail["contributors"]) == 2
    assert detail["anomaly_counts"].get("CORRUPT_IMAGE", 0) == 1


def test_coco_and_yolo_label_validation_catches_schema_and_dimension_errors(
    dataset_client: TestClient,
) -> None:
    # 1. COCO dataset with wrong declared dimensions, invalid category_id, and missing annotation
    img1 = _make_image_bytes(fmt="PNG", size=(80, 60), seed=21)
    img2 = _make_image_bytes(fmt="PNG", size=(80, 60), seed=22)
    coco_json = {
        "images": [
            {"id": 1, "file_name": "images/img1.png", "width": 999, "height": 60},  # wrong width!
            {"id": 2, "file_name": "images/img2.png", "width": 80, "height": 60},
        ],
        "categories": [{"id": 1, "name": "vehicle"}],
        "annotations": [
            {"id": 10, "image_id": 1, "category_id": 99, "bbox": [10, 10, 200, 20]}  # bad category + overflow bbox
            # image 2 has zero annotations!
        ],
    }
    coco_zip = _build_zip_bytes(
        {
            "images/img1.png": img1,
            "images/img2.png": img2,
            "annotations/instances.json": json.dumps(coco_json).encode("utf-8"),
        }
    )
    r_coco = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "coco-bad", "format": "coco"},
        files={"file": ("coco.zip", coco_zip, "application/zip")},
    )
    assert r_coco.status_code == 201
    ds_coco = r_coco.json()["dataset_id"]

    a_coco = dataset_client.post(f"/api/v1/datasets/{ds_coco}/audit", json={"sync": True}).json()
    attack_classes = {f["attack_class"] for f in a_coco["findings"]}
    assert "annotation_dimension_mismatch" in attack_classes
    assert "annotation_bbox_overflow" in attack_classes
    assert "invalid_class_reference" in attack_classes
    assert "empty_annotations" in attack_classes

    # 2. YOLO dataset with out-of-range class_id and missing label txt
    yolo_zip = _build_zip_bytes(
        {
            "classes.txt": b"car\nperson\n",
            "images/frame1.png": img1,
            "labels/frame1.txt": b"5 0.5 0.5 0.2 0.2\n",  # class 5 >= 2 classes!
            "images/frame2.png": img2,  # missing frame2.txt!
        }
    )
    r_yolo = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "yolo-bad", "format": "yolo"},
        files={"file": ("yolo.zip", yolo_zip, "application/zip")},
    )
    assert r_yolo.status_code == 201
    ds_yolo = r_yolo.json()["dataset_id"]
    a_yolo = dataset_client.post(f"/api/v1/datasets/{ds_yolo}/audit", json={"sync": True}).json()
    yolo_classes = {f["attack_class"] for f in a_yolo["findings"]}
    assert "invalid_class_reference" in yolo_classes
    assert "missing_label" in yolo_classes


def test_async_audit_lifecycle_delete_unaudited_and_rollback_on_db_error(
    dataset_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    zip_bytes = _build_zip_bytes({"clean/a.png": _make_image_bytes(seed=5)})

    # 1. Verify workspace cleanup rollback if DB write fails during upload
    def _broken_add_sample(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("Simulated DB failure")

    from app.repositories.datasets import DatasetRepository

    monkeypatch.setattr(DatasetRepository, "add_sample", _broken_add_sample)
    with pytest.raises(RuntimeError):
        dataset_client.post(
            "/api/v1/datasets/upload",
            data={"name": "rollback-ds", "format": "imagefolder"},
            files={"file": ("rb.zip", zip_bytes, "application/zip")},
        )
    datasets_root = Path(dataset_client.app.state.settings.data_dir) / "datasets"
    assert list(datasets_root.iterdir()) == []
    monkeypatch.undo()

    # 2. Normal upload -> delete unaudited works cleanly & removes workspace
    up_del = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "ephemeral", "format": "imagefolder"},
        files={"file": ("ok.zip", zip_bytes, "application/zip")},
    ).json()
    assert (datasets_root / up_del["dataset_id"]).exists()
    del_ok = dataset_client.delete(f"/api/v1/datasets/{up_del['dataset_id']}")
    assert del_ok.status_code == 200
    assert not (datasets_root / up_del["dataset_id"]).exists()

    # 3. Async background audit transitions QUEUED -> COMPLETED
    up_async = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "async-ds", "format": "imagefolder"},
        files={"file": ("ok.zip", zip_bytes, "application/zip")},
    ).json()
    run_resp = dataset_client.post(
        f"/api/v1/datasets/{up_async['dataset_id']}/audit",
        json={"sync": False, "access_tier": 1},
    )
    assert run_resp.status_code == 202
    run_id = run_resp.json()["run_id"]

    final_status = None
    for _ in range(30):
        poll = dataset_client.get(f"/api/v1/datasets/{up_async['dataset_id']}/audits/{run_id}")
        assert poll.status_code == 200
        final_status = poll.json()["status"]
        if final_status == "COMPLETED":
            break
        time.sleep(0.05)
    assert final_status == "COMPLETED"


def test_manifest_format_and_upload_size_limit_enforcement(dataset_client: TestClient) -> None:
    # 1. Manifest JSON with missing label and unindexed disk image
    manifest_payload = [
        {"sample_id": "m-1", "path": "imgs/good.webp", "label": "pedestrian", "contributor_id": "c1", "batch_id": "b1"},
        {"sample_id": "m-2", "path": "imgs/unlabeled.png"},
    ]
    manifest_zip = _build_zip_bytes(
        {
            "manifest.json": json.dumps(manifest_payload).encode("utf-8"),
            "imgs/good.webp": _make_image_bytes(fmt="WEBP", seed=31),
            "imgs/unlabeled.png": _make_image_bytes(fmt="PNG", seed=32),
            "imgs/extra_unindexed.jpg": _make_image_bytes(fmt="JPEG", seed=33),
        }
    )
    up = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "manifest-ds", "format": "manifest"},
        files={"file": ("manifest.zip", manifest_zip, "application/zip")},
    )
    assert up.status_code == 201
    did = up.json()["dataset_id"]

    audit = dataset_client.post(f"/api/v1/datasets/{did}/audit", json={"sync": True}).json()
    attacks = {f["attack_class"] for f in audit["findings"]}
    assert "missing_label" in attacks
    assert "unindexed_image" in attacks

    # 2. Exceed configured max_upload_mb (5 MB in test fixture) -> 413 UPLOAD_TOO_LARGE
    oversized = b"PK\x03\x04" + (b"\x00" * (5 * 1024 * 1024 + 64))
    over_resp = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "too-big", "format": "imagefolder"},
        files={"file": ("huge.zip", oversized, "application/zip")},
    )
    assert over_resp.status_code == 413
    assert over_resp.json()["error"]["code"] == "UPLOAD_TOO_LARGE"


def test_security_review_fixes_symlink_zip_bomb_corrupt_serve_and_queue_full(
    dataset_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    # 1. Symlink entry in ZIP archive is rejected
    symlink_buf = io.BytesIO()
    with zipfile.ZipFile(symlink_buf, "w") as zf:
        zi = zipfile.ZipInfo("cls_a/link.png")
        zi.external_attr = (0o120777 << 16)
        zf.writestr(zi, "/etc/passwd")
    sym_resp = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "symlink-zip", "format": "imagefolder"},
        files={"file": ("sym.zip", symlink_buf.getvalue(), "application/zip")},
    )
    assert sym_resp.status_code == 400
    assert sym_resp.json()["error"]["code"] == "SYMLINK_PROHIBITED"

    # 2. High-compression-ratio zip bomb rejected
    bomb_buf = io.BytesIO()
    with zipfile.ZipFile(bomb_buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("cls_a/bomb.txt", b"\x00" * (2 * 1024 * 1024))
    bomb_resp = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "bomb-zip", "format": "imagefolder"},
        files={"file": ("bomb.zip", bomb_buf.getvalue(), "application/zip")},
    )
    assert bomb_resp.status_code == 400
    assert bomb_resp.json()["error"]["code"] == "ZIP_BOMB_SUSPECTED"

    # 3. Corrupt sample cannot be served from /image endpoint & unexpected disk file flagged by /manifest
    entries = {
        "cls_a/good.png": _make_image_bytes(seed=40),
        "cls_a/spoofed.png": b"\x89PNG\r\n\x1a\nBAD_PAYLOAD",
    }
    up = dataset_client.post(
        "/api/v1/datasets/upload",
        data={"name": "corrupt-serve-check", "format": "imagefolder"},
        files={"file": ("mix.zip", _build_zip_bytes(entries), "application/zip")},
    ).json()
    did = up["dataset_id"]
    samples = dataset_client.get(f"/api/v1/datasets/{did}/samples?anomaly_flag=CORRUPT_IMAGE").json()["items"]
    assert len(samples) == 1
    bad_sample_id = samples[0]["sample_id"]
    serve_bad = dataset_client.get(f"/api/v1/datasets/{did}/samples/{bad_sample_id}/image")
    assert serve_bad.status_code == 400
    assert serve_bad.json()["error"]["code"] == "CORRUPT_SAMPLE_IMAGE"

    # Drop unexpected script on disk -> manifest integrity flags it
    files_dir = Path(dataset_client.app.state.settings.data_dir) / "datasets" / did / "files"
    (files_dir / "dropped.py").write_text("print('unexpected')", encoding="utf-8")
    manifest_after = dataset_client.get(f"/api/v1/datasets/{did}/manifest").json()
    assert manifest_after["integrity"]["intact"] is False
    assert "dropped.py" in manifest_after["integrity"]["unexpected_files"]

    # 4. Worker QueueFullError marks AuditRun FAILED rather than leaving orphan QUEUED row
    from app.core.exceptions import QueueFullError
    from app.repositories.audits import AuditRepository

    def _raise_full(*_args: object, **_kwargs: object) -> None:
        raise QueueFullError()

    monkeypatch.setattr(dataset_client.app.state.executor, "submit", _raise_full)
    full_resp = dataset_client.post(f"/api/v1/datasets/{did}/audit", json={"sync": False})
    assert full_resp.status_code == 503
    assert full_resp.json()["error"]["code"] == "JOB_QUEUE_FULL"
    with dataset_client.app.state.session_factory() as s:
        runs = AuditRepository(s).get_latest_run_for_dataset(did)
        assert runs is not None
        assert runs.status == "FAILED"
