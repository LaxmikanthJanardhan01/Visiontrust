"""AuditRun and Finding persistence repository (including interrupted job recovery)."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.audit import AuditRun, Finding


class AuditRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add_run(self, run: AuditRun) -> AuditRun:
        self.session.add(run)
        self.session.flush()
        return run

    def add_finding(self, finding: Finding) -> Finding:
        self.session.add(finding)
        self.session.flush()
        return finding

    def get_run(self, run_id: str) -> AuditRun | None:
        return self.session.get(AuditRun, run_id)

    def get_latest_run_for_dataset(self, dataset_id: str) -> AuditRun | None:
        stmt = (
            select(AuditRun)
            .where(AuditRun.dataset_id == dataset_id, AuditRun.run_type == "DATASET")
            .order_by(AuditRun.started_at_utc.desc())
            .limit(1)
        )
        return self.session.scalar(stmt)

    def list_findings(self, run_id: str) -> list[Finding]:
        stmt = select(Finding).where(Finding.run_id == run_id).order_by(Finding.created_at_utc.asc())
        return list(self.session.scalars(stmt))

    def list_findings_for_dataset(
        self,
        dataset_id: str,
        *,
        run_id: str | None = None,
        severity: str | None = None,
        detector_id: str | None = None,
        contributor_id: str | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[Finding], int]:
        stmt = select(Finding).join(AuditRun, Finding.run_id == AuditRun.run_id).where(
            AuditRun.dataset_id == dataset_id
        )
        if run_id:
            stmt = stmt.where(Finding.run_id == run_id)
        if severity:
            stmt = stmt.where(Finding.severity == severity)
        if detector_id:
            stmt = stmt.where(Finding.detector_id == detector_id)
        if contributor_id:
            stmt = stmt.where(Finding.contributor_id == contributor_id)

        total = int(self.session.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        rows = list(
            self.session.scalars(
                stmt.order_by(Finding.created_at_utc.desc(), Finding.finding_id.asc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        )
        return rows, total

    def mark_stale_runs_interrupted(self) -> int:
        """Transition unfinished QUEUED/RUNNING audit runs from prior process lifetimes to INTERRUPTED."""
        now = datetime.now(timezone.utc).isoformat()
        stmt = (
            update(AuditRun)
            .where(AuditRun.status.in_(("QUEUED", "RUNNING")))
            .values(
                status="INTERRUPTED",
                error_message="Process restarted before audit completion.",
                completed_at_utc=now,
            )
        )
        result = self.session.execute(stmt)
        self.session.flush()
        return int(result.rowcount or 0)
