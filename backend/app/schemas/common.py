"""Common foundation API schemas."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class DatabaseStatusOut(BaseModel):
    connected: bool
    dialect: str
    journal_mode: str | None = None
    foreign_keys: bool | None = None
    busy_timeout_ms: int | None = None
    synchronous: int | None = None


class WorkerStatusOut(BaseModel):
    max_workers: int
    max_queued_jobs: int
    counts: dict[str, int]


class AccessTierSummaryOut(BaseModel):
    default_tier: int
    max_model_mb: int
    max_behavioral_probes: int
    inference_timeout_sec: int


class HealthResponse(BaseModel):
    status: str = Field(description="ok | degraded")
    app_name: str
    version: str
    env: str
    api_prefix: str
    offline_strict: bool
    database: DatabaseStatusOut
    workers: WorkerStatusOut
    access_tier: AccessTierSummaryOut
    notes: list[str] = Field(default_factory=list)


class ErrorDetailOut(BaseModel):
    code: str
    message: str
    detail: Any = None
    request_id: str


class ErrorEnvelopeOut(BaseModel):
    error: ErrorDetailOut
