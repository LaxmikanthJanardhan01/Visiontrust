"""Bounded ThreadPoolExecutor with explicit job lifecycle states and startup recovery."""

from __future__ import annotations

import threading
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import StrEnum
from typing import Any, Callable, TypeVar

from app.core.exceptions import QueueFullError

T = TypeVar("T")


class JobStatus(StrEnum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    INTERRUPTED = "INTERRUPTED"


@dataclass
class JobRecord:
    job_id: str
    job_name: str
    status: JobStatus = JobStatus.QUEUED
    created_at_utc: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    started_at_utc: str | None = None
    completed_at_utc: str | None = None
    error_message: str | None = None


class BoundedJobExecutor:
    """Enforces bounded worker concurrency and bounded submission queue size."""

    def __init__(self, *, max_workers: int = 2, max_queued_jobs: int = 16) -> None:
        if max_workers < 1:
            raise ValueError("max_workers must be >= 1")
        if max_queued_jobs < 1:
            raise ValueError("max_queued_jobs must be >= 1")
        self.max_workers = max_workers
        self.max_queued_jobs = max_queued_jobs
        self._capacity_sem = threading.BoundedSemaphore(max_workers + max_queued_jobs)
        self._pool = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="visiontrust-worker")
        self._lock = threading.Lock()
        self._jobs: dict[str, JobRecord] = {}
        self._shutdown = False

    def submit(self, job_name: str, fn: Callable[..., T], *args: Any, **kwargs: Any) -> tuple[str, Future[T]]:
        """Submit work if within bounded queue capacity; otherwise fail fast with QueueFullError."""
        if self._shutdown:
            raise QueueFullError("Executor is shutting down and cannot accept new jobs.")
        if not self._capacity_sem.acquire(blocking=False):
            raise QueueFullError(
                f"Worker queue limit reached (max_workers={self.max_workers}, max_queued={self.max_queued_jobs})."
            )

        job_id = f"job_{uuid.uuid4().hex[:12]}"
        record = JobRecord(job_id=job_id, job_name=job_name, status=JobStatus.QUEUED)
        with self._lock:
            self._jobs[job_id] = record

        def _wrapped() -> T:
            with self._lock:
                record.status = JobStatus.RUNNING
                record.started_at_utc = datetime.now(timezone.utc).isoformat()
            try:
                result = fn(*args, **kwargs)
                with self._lock:
                    record.status = JobStatus.COMPLETED
                    record.completed_at_utc = datetime.now(timezone.utc).isoformat()
                return result
            except Exception as exc:
                with self._lock:
                    record.status = JobStatus.FAILED
                    record.error_message = type(exc).__name__
                    record.completed_at_utc = datetime.now(timezone.utc).isoformat()
                raise
            finally:
                self._capacity_sem.release()

        try:
            future = self._pool.submit(_wrapped)
        except Exception:
            self._capacity_sem.release()
            with self._lock:
                record.status = JobStatus.FAILED
                record.error_message = "SubmissionError"
                record.completed_at_utc = datetime.now(timezone.utc).isoformat()
            raise

        return job_id, future

    def get_job(self, job_id: str) -> JobRecord | None:
        with self._lock:
            return self._jobs.get(job_id)

    def recover_interrupted_jobs(self, prior_jobs: list[JobRecord] | None = None) -> list[JobRecord]:
        """Mark stale QUEUED or RUNNING jobs from a prior process as INTERRUPTED."""
        targets = prior_jobs if prior_jobs is not None else list(self._jobs.values())
        recovered: list[JobRecord] = []
        now = datetime.now(timezone.utc).isoformat()
        with self._lock:
            for job in targets:
                if job.status in (JobStatus.QUEUED, JobStatus.RUNNING):
                    job.status = JobStatus.INTERRUPTED
                    job.error_message = "Process restarted before job completion."
                    job.completed_at_utc = now
                    recovered.append(job)
        return recovered

    def active_counts(self) -> dict[str, int]:
        with self._lock:
            counts: dict[str, int] = {status.value: 0 for status in JobStatus}
            for rec in self._jobs.values():
                counts[rec.status.value] += 1
            return counts

    def shutdown(self, wait: bool = True) -> None:
        self._shutdown = True
        self._pool.shutdown(wait=wait)
