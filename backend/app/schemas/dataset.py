"""Pydantic v2 DTO schemas for Dataset Assurance endpoints."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class ContributorAggregateOut(BaseModel):
    contributor_id: str
    total_samples: int
    flagged_samples: int
    flagged_rate: float


class DatasetOut(BaseModel):
    dataset_id: str
    name: str
    format: str
    content_digest_sha256: str
    images_only_digest_sha256: str
    total_samples: int
    classes: list[str]
    disposition: str
    risk_score: float
    created_at_utc: str
    last_audited_at_utc: str | None = None


class AuditRunSummaryOut(BaseModel):
    run_id: str
    run_type: str
    status: str
    dataset_id: str | None = None
    access_tier: int | None = None
    overall_disposition: str
    risk_score: float
    confidence: float
    error_message: str | None = None
    started_at_utc: str
    completed_at_utc: str | None = None


class DatasetDetailOut(DatasetOut):
    contributors: list[ContributorAggregateOut]
    anomaly_counts: dict[str, int]
    latest_audit_run: AuditRunSummaryOut | None = None


class DatasetSampleOut(BaseModel):
    sample_id: str
    dataset_id: str
    rel_path: str
    image_sha256: str
    image_phash: str | None = None
    width: int | None = None
    height: int | None = None
    format_ext: str | None = None
    declared_label: str | None = None
    contributor_id: str | None = None
    batch_id: str | None = None
    quality_metrics: dict[str, float]
    anomaly_flag: str
    risk_score: float


class FindingOut(BaseModel):
    finding_id: str
    run_id: str
    module: str
    detector_id: str
    attack_class: str
    asset_type: str
    asset_ref: str
    contributor_id: str | None = None
    batch_id: str | None = None
    severity: str
    disposition: str
    raw_score: float
    confidence: float
    reason: str
    evidence: dict[str, Any]
    limitations: list[str]
    unavailable_reason: str | None = None
    created_at_utc: str


class DatasetAuditRequest(BaseModel):
    access_tier: Literal[0, 1, 2] = 1
    sync: bool = True


class AuditRunDetailOut(AuditRunSummaryOut):
    findings_count: int
    findings: list[FindingOut] = Field(default_factory=list)


class ManifestIntegrityOut(BaseModel):
    intact: bool
    manifest_digest_matches: bool
    expected_content_digest: str
    actual_content_digest: str
    modified_files: list[dict[str, str]]
    missing_files: list[str]
    unexpected_files: list[str]


class DatasetManifestOut(BaseModel):
    dataset_id: str
    manifest: dict[str, Any]
    integrity: ManifestIntegrityOut


class PaginatedDatasetsOut(BaseModel):
    items: list[DatasetOut]
    total: int
    page: int
    page_size: int


class PaginatedDatasetSamplesOut(BaseModel):
    items: list[DatasetSampleOut]
    total: int
    page: int
    page_size: int


class PaginatedFindingsOut(BaseModel):
    items: list[FindingOut]
    total: int
    page: int
    page_size: int
