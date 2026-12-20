"""Foundation health and runtime diagnostic endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import Engine

from app.api.deps import get_app_settings, get_db_engine, get_executor
from app.core.access_tier import TIER_POLICIES, AccessTier
from app.core.config import Settings
from app.core.database import check_database_health
from app.core.offline import is_offline_strict_enabled
from app.schemas.common import AccessTierSummaryOut, DatabaseStatusOut, HealthResponse, WorkerStatusOut
from app.workers.executor import BoundedJobExecutor

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
def get_health(
    settings: Settings = Depends(get_app_settings),
    engine: Engine = Depends(get_db_engine),
    executor: BoundedJobExecutor = Depends(get_executor),
) -> HealthResponse:
    """Verify FastAPI startup, database connectivity, SQLite WAL state, and worker limits."""
    db_info = check_database_health(engine)
    policy = TIER_POLICIES[AccessTier(settings.default_access_tier)]
    status_value = "ok" if db_info.get("connected") else "degraded"
    return HealthResponse(
        status=status_value,
        app_name=settings.app_name,
        version=settings.app_version,
        env=settings.env,
        api_prefix=settings.api_v1_prefix,
        offline_strict=is_offline_strict_enabled(),
        database=DatabaseStatusOut(**db_info),
        workers=WorkerStatusOut(
            max_workers=executor.max_workers,
            max_queued_jobs=executor.max_queued_jobs,
            counts=executor.active_counts(),
        ),
        access_tier=AccessTierSummaryOut(
            default_tier=int(policy.tier),
            max_model_mb=policy.max_model_mb,
            max_behavioral_probes=policy.max_behavioral_probes,
            inference_timeout_sec=policy.inference_timeout_sec,
        ),
        notes=[
            "Phase 2 backend foundation active; domain schema tables and assurance engines pending subsequent phases."
        ],
    )
