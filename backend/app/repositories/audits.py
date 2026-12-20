"""AuditRun and Finding persistence repository (including interrupted job recovery)."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select, update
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

    def list_findings(self, run_id: str) -> list[Finding]:
        stmt = select(Finding).where(Finding.run_id == run_id).order_by(Finding.created_at_utc.asc())
        return list(self.session.scalars(stmt))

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
