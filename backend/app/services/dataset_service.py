"""Dataset Assurance application service orchestrating ingestion, persistence, and analysis."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import UploadFile
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.database import transaction_scope
from app.core.exceptions import InvalidInputError, NotFoundError, VisionTrustError
from app.engines.dataset.detectors import DetectedFinding, run_dataset_assurance_checks
from app.engines.dataset.fingerprint import (
    FingerprintedSample,
    build_deterministic_manifest,
    fingerprint_sample_file,
    verify_manifest_integrity,
    write_dataset_manifest,
)
from app.engines.dataset.parsers import DatasetFormat, parse_dataset_directory
from app.models.audit import AuditRun, Finding
from app.models.dataset import Dataset, DatasetSample
from app.repositories.audits import AuditRepository
from app.repositories.datasets import DatasetRepository
from app.schemas.dataset import (
    AuditRunDetailOut,
    AuditRunSummaryOut,
    ContributorAggregateOut,
    DatasetDetailOut,
    DatasetManifestOut,
    DatasetOut,
    DatasetSampleOut,
    FindingOut,
    ManifestIntegrityOut,
)
from app.security.sandbox import inspect_image_bytes_magic, safe_extract_zip, sanitize_filename
from app.storage.workspace import DatasetStorageManager
from app.workers.executor import BoundedJobExecutor


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_dataset_out(ds: Dataset) -> DatasetOut:
    return DatasetOut(
        dataset_id=ds.dataset_id,
        name=ds.name,
        format=ds.format,
        content_digest_sha256=ds.content_digest_sha256,
        images_only_digest_sha256=ds.images_only_digest_sha256,
        total_samples=ds.total_samples,
        classes=json.loads(ds.classes_json or "[]"),
        disposition=ds.disposition,
        risk_score=ds.risk_score,
        created_at_utc=ds.created_at_utc,
        last_audited_at_utc=ds.last_audited_at_utc,
    )


def _to_sample_out(sample: DatasetSample) -> DatasetSampleOut:
    return DatasetSampleOut(
        sample_id=sample.sample_id,
        dataset_id=sample.dataset_id,
        rel_path=sample.rel_path,
        image_sha256=sample.image_sha256,
        image_phash=sample.image_phash,
        width=sample.width,
        height=sample.height,
        format_ext=sample.format_ext,
        declared_label=sample.declared_label,
        contributor_id=sample.contributor_id,
        batch_id=sample.batch_id,
        quality_metrics=json.loads(sample.quality_metrics_json or "{}"),
        anomaly_flag=sample.anomaly_flag,
        risk_score=sample.risk_score,
    )


def _to_finding_out(finding: Finding) -> FindingOut:
    return FindingOut(
        finding_id=finding.finding_id,
        run_id=finding.run_id,
        module=finding.module,
        detector_id=finding.detector_id,
        attack_class=finding.attack_class,
        asset_type=finding.asset_type,
        asset_ref=finding.asset_ref,
        contributor_id=finding.contributor_id,
        batch_id=finding.batch_id,
        severity=finding.severity,
        disposition=finding.disposition,
        raw_score=finding.raw_score,
        confidence=finding.confidence,
        reason=finding.reason,
        evidence=json.loads(finding.evidence_json or "{}"),
        limitations=json.loads(finding.limitations_json or "[]"),
        unavailable_reason=finding.unavailable_reason,
        created_at_utc=finding.created_at_utc,
    )


def _to_run_summary_out(run: AuditRun) -> AuditRunSummaryOut:
    return AuditRunSummaryOut(
        run_id=run.run_id,
        run_type=run.run_type,
        status=run.status,
        dataset_id=run.dataset_id,
        access_tier=run.access_tier,
        overall_disposition=run.overall_disposition,
        risk_score=run.risk_score,
        confidence=run.confidence,
        error_message=run.error_message,
        started_at_utc=run.started_at_utc,
        completed_at_utc=run.completed_at_utc,
    )


class DatasetService:
    """Handles secure dataset upload, fingerprinting, persistence, and CPU assurance analysis."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.storage = DatasetStorageManager(settings)

    async def ingest_dataset_upload(
        self,
        *,
        session_factory: sessionmaker[Session],
        upload_file: UploadFile,
        name: str,
        dataset_format: DatasetFormat,
        contributors_csv: UploadFile | None = None,
    ) -> DatasetOut:
        clean_name = name.strip()
        if not clean_name:
            raise InvalidInputError("Dataset name must not be empty.", code="INVALID_DATASET_NAME")

        safe_archive_name = sanitize_filename(upload_file.filename, fallback="dataset.zip")
        if not safe_archive_name.lower().endswith(".zip"):
            raise InvalidInputError(
                "Dataset upload requires a .zip archive containing images and structure metadata.",
                code="UNSUPPORTED_UPLOAD_TYPE",
            )

        max_upload_bytes = self.settings.max_upload_mb * 1024 * 1024
        dataset_id = f"ds_{uuid.uuid4().hex[:12]}"

        csv_bytes: bytes | None = None
        if contributors_csv is not None:
            safe_csv_name = sanitize_filename(contributors_csv.filename, fallback="contributors.csv")
            if not safe_csv_name.lower().endswith(".csv"):
                raise InvalidInputError("contributors_csv must be a .csv file.", code="INVALID_CSV")
            csv_bytes = await contributors_csv.read(5 * 1024 * 1024 + 1)
            if len(csv_bytes) > 5 * 1024 * 1024:
                raise VisionTrustError(status_code=413, code="CSV_TOO_LARGE", message="contributors_csv exceeds 5 MB limit.")

        with self.storage.staging_dir() as stage_dir:
            staged_zip = stage_dir / safe_archive_name
            total_written = 0
            with staged_zip.open("wb") as handle:
                while chunk := await upload_file.read(1024 * 1024):
                    total_written += len(chunk)
                    if total_written > max_upload_bytes:
                        raise VisionTrustError(
                            status_code=413,
                            code="UPLOAD_TOO_LARGE",
                            message=f"Uploaded file exceeds {self.settings.max_upload_mb} MB limit.",
                        )
                    handle.write(chunk)

            extracted_root = stage_dir / "files"
            safe_extract_zip(staged_zip, extracted_root, self.settings)
            layout = parse_dataset_directory(
                files_root=extracted_root,
                dataset_format=dataset_format,
                contributors_csv_bytes=csv_bytes,
            )

            fingerprinted: list[FingerprintedSample] = []
            for entry in layout.samples:
                fingerprinted.append(
                    fingerprint_sample_file(
                        sample_id=entry.sample_id,
                        rel_path=entry.rel_path,
                        abs_path=entry.abs_path,
                        declared_label=entry.declared_label,
                        contributor_id=entry.contributor_id,
                        batch_id=entry.batch_id,
                        max_image_pixels=self.settings.max_image_pixels,
                    )
                )

            manifest, content_digest, images_digest = build_deterministic_manifest(
                dataset_id=dataset_id,
                name=clean_name,
                dataset_format=layout.format,
                classes=layout.classes,
                samples=fingerprinted,
            )

            workspace_dir = self.storage.promote_staged_files(extracted_root, dataset_id)
            try:
                write_dataset_manifest(workspace_dir, manifest)

                with transaction_scope(session_factory) as session:
                    ds_repo = DatasetRepository(session)
                    ds_record = Dataset(
                        dataset_id=dataset_id,
                        name=clean_name,
                        format=layout.format,
                        content_digest_sha256=content_digest,
                        images_only_digest_sha256=images_digest,
                        total_samples=len(fingerprinted),
                        classes_json=json.dumps(layout.classes),
                        storage_relpath=f"datasets/{dataset_id}",
                        disposition="REVIEW",
                        risk_score=0.0,
                    )
                    ds_repo.add(ds_record)

                    for fp in fingerprinted:
                        initial_flag = "CLEAN" if fp.readable else "CORRUPT_IMAGE"
                        initial_risk = 0.0 if fp.readable else 1.0
                        ds_repo.add_sample(
                            DatasetSample(
                                dataset_id=dataset_id,
                                sample_id=fp.sample_id,
                                rel_path=fp.rel_path,
                                image_sha256=fp.image_sha256,
                                image_phash=fp.image_phash,
                                width=fp.width,
                                height=fp.height,
                                format_ext=fp.format_ext,
                                declared_label=fp.declared_label,
                                contributor_id=fp.contributor_id,
                                batch_id=fp.batch_id,
                                quality_metrics_json=json.dumps(
                                    {
                                        **fp.quality_metrics,
                                        **(
                                            {}
                                            if fp.readable
                                            else {"corrupt": 1.0}
                                        ),
                                    }
                                ),
                                anomaly_flag=initial_flag,
                                risk_score=initial_risk,
                            )
                        )
                    return _to_dataset_out(ds_record)
            except Exception:
                # Roll back persisted files on disk if DB transaction fails
                self.storage.delete_dataset_workspace(dataset_id)
                raise

    def get_dataset_detail(self, session: Session, dataset_id: str) -> DatasetDetailOut:
        ds_repo = DatasetRepository(session)
        audit_repo = AuditRepository(session)
        ds = ds_repo.get(dataset_id)
        if ds is None:
            raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")

        samples = ds_repo.list_samples(dataset_id)
        anomaly_counts: dict[str, int] = {}
        contrib_buckets: dict[str, dict[str, int]] = {}
        for s in samples:
            anomaly_counts[s.anomaly_flag] = anomaly_counts.get(s.anomaly_flag, 0) + 1
            if s.contributor_id:
                bucket = contrib_buckets.setdefault(s.contributor_id, {"total": 0, "flagged": 0})
                bucket["total"] += 1
                if s.anomaly_flag != "CLEAN":
                    bucket["flagged"] += 1

        contributors = [
            ContributorAggregateOut(
                contributor_id=cid,
                total_samples=stats["total"],
                flagged_samples=stats["flagged"],
                flagged_rate=round(stats["flagged"] / max(1, stats["total"]), 4),
            )
            for cid, stats in sorted(contrib_buckets.items())
        ]
        latest_run = audit_repo.get_latest_run_for_dataset(dataset_id)

        base = _to_dataset_out(ds)
        return DatasetDetailOut(
            **base.model_dump(),
            contributors=contributors,
            anomaly_counts=anomaly_counts,
            latest_audit_run=_to_run_summary_out(latest_run) if latest_run else None,
        )

    def get_manifest_with_integrity(self, session: Session, dataset_id: str) -> DatasetManifestOut:
        ds = DatasetRepository(session).get(dataset_id)
        if ds is None:
            raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")

        workspace = self.storage.dataset_workspace(dataset_id)
        manifest_path = workspace / "manifest.json"
        if not manifest_path.is_file():
            raise NotFoundError(f"Manifest not found for dataset '{dataset_id}'.", code="MANIFEST_MISSING")

        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        integrity = verify_manifest_integrity(workspace, ds.content_digest_sha256)
        return DatasetManifestOut(
            dataset_id=dataset_id,
            manifest=manifest,
            integrity=ManifestIntegrityOut(**integrity),
        )

    def resolve_sample_image_path(self, session: Session, dataset_id: str, sample_id: str) -> tuple[Path, str]:
        ds = DatasetRepository(session).get(dataset_id)
        if ds is None:
            raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")
        sample = DatasetRepository(session).get_sample(dataset_id, sample_id)
        if sample is None:
            raise NotFoundError(f"Sample '{sample_id}' not found in dataset '{dataset_id}'.", code="SAMPLE_NOT_FOUND")

        if sample.width is None or sample.anomaly_flag == "CORRUPT_IMAGE":
            raise InvalidInputError(
                "Sample failed content validation and cannot be served as an image.",
                code="CORRUPT_SAMPLE_IMAGE",
            )

        files_root = (self.storage.dataset_workspace(dataset_id) / "files").resolve()
        candidate = (files_root / sample.rel_path).resolve()
        if candidate.is_symlink() or not candidate.is_relative_to(files_root) or not candidate.is_file():
            raise NotFoundError("Sample image file unavailable on disk.", code="SAMPLE_FILE_MISSING")
        if inspect_image_bytes_magic(candidate.read_bytes()[:16]) is None:
            raise InvalidInputError(
                "Sample image signature invalid on disk.",
                code="CORRUPT_SAMPLE_IMAGE",
            )
        ext = (sample.format_ext or candidate.suffix.lstrip(".")).lower()
        media = "image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}"
        return candidate, media

    def start_or_run_audit(
        self,
        *,
        session_factory: sessionmaker[Session],
        executor: BoundedJobExecutor,
        dataset_id: str,
        access_tier: int,
        sync: bool,
    ) -> AuditRunDetailOut:
        run_id = f"run_{uuid.uuid4().hex[:12]}"
        with transaction_scope(session_factory) as session:
            ds = DatasetRepository(session).get(dataset_id)
            if ds is None:
                raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")
            AuditRepository(session).add_run(
                AuditRun(
                    run_id=run_id,
                    run_type="DATASET",
                    status="QUEUED",
                    dataset_id=dataset_id,
                    access_tier=access_tier,
                    overall_disposition="REVIEW",
                    risk_score=0.0,
                    confidence=0.0,
                )
            )

        if sync:
            self._execute_dataset_audit(session_factory=session_factory, dataset_id=dataset_id, run_id=run_id)
            with transaction_scope(session_factory) as session:
                return self.get_audit_run_detail(session, dataset_id, run_id)

        try:
            executor.submit(
                f"dataset-audit:{dataset_id}",
                self._execute_dataset_audit,
                session_factory=session_factory,
                dataset_id=dataset_id,
                run_id=run_id,
            )
        except Exception as exc:
            with transaction_scope(session_factory) as err_session:
                err_run = AuditRepository(err_session).get_run(run_id)
                if err_run is not None:
                    err_run.status = "FAILED"
                    err_run.error_message = f"{type(exc).__name__}"
                    err_run.completed_at_utc = _utc_now()
            raise

        with transaction_scope(session_factory) as session:
            return self.get_audit_run_detail(session, dataset_id, run_id)

    def _execute_dataset_audit(
        self,
        *,
        session_factory: sessionmaker[Session],
        dataset_id: str,
        run_id: str,
    ) -> None:
        with transaction_scope(session_factory) as session:
            run_obj = AuditRepository(session).get_run(run_id)
            if run_obj is None:
                return
            run_obj.status = "RUNNING"

        try:
            with transaction_scope(session_factory) as session:
                ds_repo = DatasetRepository(session)
                ds = ds_repo.get(dataset_id)
                if ds is None:
                    raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")

                workspace = self.storage.dataset_workspace(dataset_id)
                files_root = workspace / "files"
                integrity = verify_manifest_integrity(workspace, ds.content_digest_sha256)

                db_samples = ds_repo.list_samples(dataset_id)
                contrib_lookup = {
                    s.rel_path: (s.contributor_id, s.batch_id) for s in db_samples
                }
                layout = parse_dataset_directory(
                    files_root=files_root,
                    dataset_format=ds.format,  # type: ignore[arg-type]
                )

                # Re-verify current disk sample bytes/quality so post-ingest tampering is reflected cleanly
                live_samples: list[dict[str, Any]] = []
                parsed_by_rel = {e.rel_path: e for e in layout.samples}
                for db_s in db_samples:
                    entry = parsed_by_rel.get(db_s.rel_path)
                    abs_path = (files_root / db_s.rel_path).resolve()
                    if abs_path.is_file() and abs_path.is_relative_to(files_root.resolve()):
                        fp = fingerprint_sample_file(
                            sample_id=db_s.sample_id,
                            rel_path=db_s.rel_path,
                            abs_path=abs_path,
                            declared_label=entry.declared_label if entry else db_s.declared_label,
                            contributor_id=db_s.contributor_id,
                            batch_id=db_s.batch_id,
                            max_image_pixels=self.settings.max_image_pixels,
                        )
                        live_samples.append(
                            {
                                "sample_id": db_s.sample_id,
                                "rel_path": db_s.rel_path,
                                "image_sha256": fp.image_sha256,
                                "image_phash": fp.image_phash,
                                "width": fp.width,
                                "height": fp.height,
                                "declared_label": fp.declared_label,
                                "contributor_id": fp.contributor_id,
                                "batch_id": fp.batch_id,
                                "readable": fp.readable,
                                "validation_error": fp.validation_error,
                                "quality_metrics": fp.quality_metrics,
                            }
                        )
                    else:
                        live_samples.append(
                            {
                                "sample_id": db_s.sample_id,
                                "rel_path": db_s.rel_path,
                                "image_sha256": db_s.image_sha256,
                                "image_phash": db_s.image_phash,
                                "width": db_s.width,
                                "height": db_s.height,
                                "declared_label": db_s.declared_label,
                                "contributor_id": db_s.contributor_id,
                                "batch_id": db_s.batch_id,
                                "readable": False,
                                "validation_error": "Missing file on disk after ingestion.",
                                "quality_metrics": {},
                            }
                        )

                for entry in layout.samples:
                    if entry.rel_path in contrib_lookup:
                        c_id, b_id = contrib_lookup[entry.rel_path]
                        entry.contributor_id = entry.contributor_id or c_id
                        entry.batch_id = entry.batch_id or b_id

                # Align parsed sample IDs to stored sample IDs by rel_path
                id_by_rel = {s["rel_path"]: s["sample_id"] for s in live_samples}
                for entry in layout.samples:
                    if entry.rel_path in id_by_rel:
                        entry.sample_id = id_by_rel[entry.rel_path]

                analysis = run_dataset_assurance_checks(
                    dataset_id=dataset_id,
                    samples=live_samples,
                    parsed_entries=layout.samples,
                    structural_issues=layout.structural_issues,
                    integrity_report=integrity,
                )

                # Persist findings & update sample/dataset/audit_run records atomically
                audit_repo = AuditRepository(session)
                detected: list[DetectedFinding] = analysis["findings"]
                for df in detected:
                    audit_repo.add_finding(
                        Finding(
                            finding_id=df.finding_id,
                            run_id=run_id,
                            module="DATASET",
                            detector_id=df.detector_id,
                            attack_class=df.attack_class,
                            asset_type=df.asset_type,
                            asset_ref=df.asset_ref,
                            contributor_id=df.contributor_id,
                            batch_id=df.batch_id,
                            severity=df.severity,
                            disposition=df.disposition,
                            raw_score=df.raw_score,
                            confidence=df.confidence,
                            reason=df.reason,
                            evidence_json=json.dumps(df.evidence),
                            limitations_json=json.dumps(df.limitations),
                        )
                    )

                sample_flags: dict[str, str] = analysis["sample_flags"]
                sample_risks: dict[str, float] = analysis["sample_risks"]
                for db_s in db_samples:
                    db_s.anomaly_flag = sample_flags.get(db_s.sample_id, "CLEAN")
                    db_s.risk_score = sample_risks.get(db_s.sample_id, 0.0)

                now = _utc_now()
                ds.disposition = analysis["overall_disposition"]
                ds.risk_score = analysis["risk_score"]
                ds.last_audited_at_utc = now

                run_obj = audit_repo.get_run(run_id)
                assert run_obj is not None
                run_obj.status = "COMPLETED"
                run_obj.overall_disposition = analysis["overall_disposition"]
                run_obj.risk_score = analysis["risk_score"]
                run_obj.confidence = analysis["confidence"]
                run_obj.completed_at_utc = now
        except Exception as exc:
            with transaction_scope(session_factory) as err_session:
                err_run = AuditRepository(err_session).get_run(run_id)
                if err_run is not None:
                    err_run.status = "FAILED"
                    err_run.error_message = f"{type(exc).__name__}"
                    err_run.completed_at_utc = _utc_now()
            if not isinstance(exc, VisionTrustError):
                raise

    def get_audit_run_detail(self, session: Session, dataset_id: str, run_id: str) -> AuditRunDetailOut:
        audit_repo = AuditRepository(session)
        run = audit_repo.get_run(run_id)
        if run is None or run.dataset_id != dataset_id:
            raise NotFoundError(f"Audit run '{run_id}' not found for dataset '{dataset_id}'.", code="AUDIT_RUN_NOT_FOUND")
        findings = audit_repo.list_findings(run_id)
        return AuditRunDetailOut(
            **_to_run_summary_out(run).model_dump(),
            findings_count=len(findings),
            findings=[_to_finding_out(f) for f in findings],
        )

    def delete_dataset(self, session_factory: sessionmaker[Session], dataset_id: str) -> None:
        try:
            with transaction_scope(session_factory) as session:
                repo = DatasetRepository(session)
                ds = repo.get(dataset_id)
                if ds is None:
                    raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")
                repo.delete(ds)
        except IntegrityError as exc:
            raise VisionTrustError(
                status_code=409,
                code="DATASET_REFERENCED",
                message=f"Dataset '{dataset_id}' cannot be deleted because existing audit runs or profiles reference it.",
            ) from exc

        self.storage.delete_dataset_workspace(dataset_id)
