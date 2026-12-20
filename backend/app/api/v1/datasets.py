"""Dataset Assurance API v1 endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, sessionmaker

from app.api.deps import get_app_settings, get_db, get_executor, get_session_factory
from app.core.config import Settings
from app.core.exceptions import NotFoundError
from app.engines.dataset.parsers import DatasetFormat
from app.repositories.audits import AuditRepository
from app.repositories.datasets import DatasetRepository
from app.schemas.dataset import (
    AuditRunDetailOut,
    DatasetAuditRequest,
    DatasetDetailOut,
    DatasetManifestOut,
    DatasetOut,
    PaginatedDatasetsOut,
    PaginatedDatasetSamplesOut,
    PaginatedFindingsOut,
)
from app.services.dataset_service import (
    DatasetService,
    _to_dataset_out,
    _to_finding_out,
    _to_sample_out,
)
from app.workers.executor import BoundedJobExecutor

router = APIRouter(prefix="/datasets", tags=["Datasets"])


@router.post("/upload", response_model=DatasetOut, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(...),
    name: str = Form(...),
    format: DatasetFormat = Form("imagefolder"),
    contributors_csv: UploadFile | None = File(None),
    settings: Settings = Depends(get_app_settings),
    session_factory: sessionmaker[Session] = Depends(get_session_factory),
) -> DatasetOut:
    """Safely ingest, validate, fingerprint, and register a dataset ZIP archive."""
    service = DatasetService(settings)
    return await service.ingest_dataset_upload(
        session_factory=session_factory,
        upload_file=file,
        name=name,
        dataset_format=format,
        contributors_csv=contributors_csv,
    )


@router.get("", response_model=PaginatedDatasetsOut)
def list_datasets(
    disposition: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
) -> PaginatedDatasetsOut:
    """List ingested datasets with pagination and disposition/name filtering."""
    items, total = DatasetRepository(db).list_paginated(
        disposition=disposition, search=search, page=page, page_size=page_size
    )
    return PaginatedDatasetsOut(
        items=[_to_dataset_out(ds) for ds in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{dataset_id}", response_model=DatasetDetailOut)
def get_dataset(
    dataset_id: str,
    settings: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
) -> DatasetDetailOut:
    """Retrieve dataset metadata, anomaly counts, contributor aggregates, and latest audit status."""
    return DatasetService(settings).get_dataset_detail(db, dataset_id)


@router.get("/{dataset_id}/samples", response_model=PaginatedDatasetSamplesOut)
def list_dataset_samples(
    dataset_id: str,
    anomaly_flag: str | None = Query(None),
    contributor_id: str | None = Query(None),
    batch_id: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
) -> PaginatedDatasetSamplesOut:
    """Retrieve paginated sample fingerprints and quality metadata."""
    repo = DatasetRepository(db)
    if repo.get(dataset_id) is None:
        raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")
    items, total = repo.list_samples_paginated(
        dataset_id,
        anomaly_flag=anomaly_flag,
        contributor_id=contributor_id,
        batch_id=batch_id,
        page=page,
        page_size=page_size,
    )
    return PaginatedDatasetSamplesOut(
        items=[_to_sample_out(s) for s in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{dataset_id}/samples/{sample_id}/image")
def get_sample_image(
    dataset_id: str,
    sample_id: str,
    settings: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Serve a confined validated image file safely with nosniff and no-store headers."""
    path, media_type = DatasetService(settings).resolve_sample_image_path(db, dataset_id, sample_id)
    return FileResponse(
        path=path,
        media_type=media_type,
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/{dataset_id}/manifest", response_model=DatasetManifestOut)
def get_dataset_manifest(
    dataset_id: str,
    settings: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
) -> DatasetManifestOut:
    """Return canonical dataset manifest and verify current files against recorded digests."""
    return DatasetService(settings).get_manifest_with_integrity(db, dataset_id)


@router.post("/{dataset_id}/audit", response_model=AuditRunDetailOut)
def audit_dataset(
    dataset_id: str,
    payload: DatasetAuditRequest,
    response: Response,
    settings: Settings = Depends(get_app_settings),
    session_factory: sessionmaker[Session] = Depends(get_session_factory),
    executor: BoundedJobExecutor = Depends(get_executor),
) -> AuditRunDetailOut:
    """Run (sync=true) or enqueue (sync=false) dataset assurance analysis."""
    result = DatasetService(settings).start_or_run_audit(
        session_factory=session_factory,
        executor=executor,
        dataset_id=dataset_id,
        access_tier=payload.access_tier,
        sync=payload.sync,
    )
    if not payload.sync:
        response.status_code = status.HTTP_202_ACCEPTED
    return result


@router.get("/{dataset_id}/audits/{run_id}", response_model=AuditRunDetailOut)
def get_dataset_audit_status(
    dataset_id: str,
    run_id: str,
    settings: Settings = Depends(get_app_settings),
    db: Session = Depends(get_db),
) -> AuditRunDetailOut:
    """Retrieve status and findings of a dataset audit run."""
    return DatasetService(settings).get_audit_run_detail(db, dataset_id, run_id)


@router.get("/{dataset_id}/findings", response_model=PaginatedFindingsOut)
def list_dataset_findings(
    dataset_id: str,
    run_id: str | None = Query(None),
    severity: str | None = Query(None),
    detector_id: str | None = Query(None),
    contributor_id: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> PaginatedFindingsOut:
    """Retrieve paginated dataset assurance findings."""
    if DatasetRepository(db).get(dataset_id) is None:
        raise NotFoundError(f"Dataset '{dataset_id}' not found.", code="DATASET_NOT_FOUND")
    items, total = AuditRepository(db).list_findings_for_dataset(
        dataset_id,
        run_id=run_id,
        severity=severity,
        detector_id=detector_id,
        contributor_id=contributor_id,
        page=page,
        page_size=page_size,
    )
    return PaginatedFindingsOut(
        items=[_to_finding_out(f) for f in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.delete("/{dataset_id}", status_code=status.HTTP_200_OK)
def delete_dataset(
    dataset_id: str,
    settings: Settings = Depends(get_app_settings),
    session_factory: sessionmaker[Session] = Depends(get_session_factory),
) -> dict[str, str]:
    """Delete an unaudited dataset and remove its isolated local workspace."""
    DatasetService(settings).delete_dataset(session_factory, dataset_id)
    return {"deleted": dataset_id}
