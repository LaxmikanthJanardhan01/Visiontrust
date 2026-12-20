"""AuditRun and Finding ORM models."""

from __future__ import annotations

from sqlalchemy import CheckConstraint, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.identity import utc_now_iso


class AuditRun(Base):
    __tablename__ = "audit_runs"
    __table_args__ = (
        CheckConstraint(
            "run_type IN ('DATASET','MODEL','SHIFT','PROVENANCE','FULL')",
            name="ck_audit_runs_type",
        ),
        CheckConstraint(
            "status IN ('QUEUED','RUNNING','COMPLETED','FAILED','INTERRUPTED')",
            name="ck_audit_runs_status",
        ),
        CheckConstraint("access_tier IS NULL OR access_tier IN (0,1,2)", name="ck_audit_runs_tier"),
        CheckConstraint(
            "overall_disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE')",
            name="ck_audit_runs_disposition",
        ),
        Index("idx_runs_dataset", "dataset_id"),
        Index("idx_runs_model", "model_id"),
        Index("idx_runs_status", "status"),
    )

    run_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    run_type: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="QUEUED")
    dataset_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("datasets.dataset_id", ondelete="RESTRICT"), nullable=True
    )
    model_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("models_registry.model_id", ondelete="RESTRICT"), nullable=True
    )
    access_tier: Mapped[int | None] = mapped_column(Integer, nullable=True)
    overall_disposition: Mapped[str] = mapped_column(String(16), nullable=False, default="REVIEW")
    risk_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    initiated_by_user: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True
    )
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)
    completed_at_utc: Mapped[str | None] = mapped_column(String(64), nullable=True)

    dataset: Mapped["Dataset | None"] = relationship(back_populates="audit_runs")
    model: Mapped["RegisteredModel | None"] = relationship(back_populates="audit_runs")
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="audit_run", cascade="all, delete-orphan", passive_deletes=True
    )
    reports: Mapped[list["Report"]] = relationship(back_populates="audit_run", passive_deletes="all")


class Finding(Base):
    __tablename__ = "findings"
    __table_args__ = (
        CheckConstraint(
            "module IN ('DATASET','MODEL','INFERENCE','SHIFT','PROVENANCE','GOVERNANCE')",
            name="ck_findings_module",
        ),
        CheckConstraint(
            "asset_type IN ('sample','contributor','batch','dataset','model','receipt','shift')",
            name="ck_findings_asset_type",
        ),
        CheckConstraint("severity IN ('LOW','MEDIUM','HIGH','CRITICAL')", name="ck_findings_severity"),
        CheckConstraint(
            "disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE')",
            name="ck_findings_disposition",
        ),
        CheckConstraint("raw_score >= 0.0 AND raw_score <= 1.0", name="ck_findings_raw_score"),
        CheckConstraint("confidence >= 0.0 AND confidence <= 1.0", name="ck_findings_confidence"),
        Index("idx_findings_run", "run_id"),
        Index("idx_findings_severity", "severity"),
        Index("idx_findings_contrib", "contributor_id"),
    )

    finding_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("audit_runs.run_id", ondelete="CASCADE"), nullable=False
    )
    module: Mapped[str] = mapped_column(String(32), nullable=False)
    detector_id: Mapped[str] = mapped_column(String(64), nullable=False)
    attack_class: Mapped[str] = mapped_column(String(64), nullable=False)
    asset_type: Mapped[str] = mapped_column(String(32), nullable=False)
    asset_ref: Mapped[str] = mapped_column(String(255), nullable=False)
    contributor_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    batch_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    severity: Mapped[str] = mapped_column(String(16), nullable=False)
    disposition: Mapped[str] = mapped_column(String(16), nullable=False)
    raw_score: Mapped[float] = mapped_column(Float, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    limitations_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    unavailable_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    audit_run: Mapped[AuditRun] = relationship(back_populates="findings")
