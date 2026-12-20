"""Distribution shift ReferenceProfile and DistributionComparison ORM models."""

from __future__ import annotations

from sqlalchemy import CheckConstraint, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.identity import utc_now_iso


class ReferenceProfile(Base):
    __tablename__ = "reference_profiles"
    __table_args__ = (Index("idx_profiles_dataset", "dataset_id"),)

    profile_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False, unique=True)
    dataset_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("datasets.dataset_id", ondelete="RESTRICT"), nullable=False
    )
    sample_count: Mapped[int] = mapped_column(Integer, nullable=False)
    profile_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    summary_stats_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    histograms_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    embeddings_blob_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_by_user: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True
    )
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    dataset: Mapped["Dataset"] = relationship(back_populates="reference_profiles")
    comparisons: Mapped[list["DistributionComparison"]] = relationship(
        back_populates="reference_profile", passive_deletes="all"
    )


class DistributionComparison(Base):
    __tablename__ = "distribution_comparisons"
    __table_args__ = (
        CheckConstraint(
            "classification IN ('NO_MATERIAL_SHIFT','OPERATIONAL_DRIFT','SUSPICIOUS_MANIPULATION')",
            name="ck_shift_classification",
        ),
        CheckConstraint(
            "disposition IN ('ACCEPT','REVIEW','QUARANTINE')",
            name="ck_shift_disposition",
        ),
        Index("idx_shift_ref_target", "reference_profile_id", "target_dataset_id"),
    )

    comparison_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    run_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("audit_runs.run_id", ondelete="SET NULL"), nullable=True
    )
    reference_profile_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("reference_profiles.profile_id", ondelete="RESTRICT"), nullable=False
    )
    target_dataset_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("datasets.dataset_id", ondelete="RESTRICT"), nullable=False
    )
    total_shift_score: Mapped[float] = mapped_column(Float, nullable=False)
    mmd_statistic: Mapped[float | None] = mapped_column(Float, nullable=True)
    mmd_p_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    classification: Mapped[str] = mapped_column(String(32), nullable=False)
    disposition: Mapped[str] = mapped_column(String(16), nullable=False)
    metrics_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    histograms_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    disclaimer: Mapped[str] = mapped_column(Text, nullable=False)
    compared_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    reference_profile: Mapped[ReferenceProfile] = relationship(back_populates="comparisons")
