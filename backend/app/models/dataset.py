"""Dataset and DatasetSample ORM models."""

from __future__ import annotations

from sqlalchemy import CheckConstraint, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.identity import utc_now_iso


class Dataset(Base):
    __tablename__ = "datasets"
    __table_args__ = (
        CheckConstraint("format IN ('coco','yolo','imagefolder','manifest')", name="ck_datasets_format"),
        CheckConstraint("total_samples >= 0", name="ck_datasets_total_samples"),
        CheckConstraint(
            "disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE')",
            name="ck_datasets_disposition",
        ),
        Index("idx_datasets_digest", "content_digest_sha256"),
    )

    dataset_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    format: Mapped[str] = mapped_column(String(32), nullable=False)
    content_digest_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    images_only_digest_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    total_samples: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    classes_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    storage_relpath: Mapped[str] = mapped_column(String(500), nullable=False)
    disposition: Mapped[str] = mapped_column(String(16), nullable=False, default="REVIEW")
    risk_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    submitted_by_actor: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="RESTRICT"), nullable=True
    )
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)
    last_audited_at_utc: Mapped[str | None] = mapped_column(String(64), nullable=True)

    samples: Mapped[list["DatasetSample"]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan", passive_deletes=True
    )
    audit_runs: Mapped[list["AuditRun"]] = relationship(
        back_populates="dataset", passive_deletes="all"
    )
    reference_profiles: Mapped[list["ReferenceProfile"]] = relationship(
        back_populates="dataset", passive_deletes="all"
    )


class DatasetSample(Base):
    __tablename__ = "dataset_samples"
    __table_args__ = (
        UniqueConstraint("dataset_id", "sample_id", name="uq_dataset_sample_id"),
        Index("idx_samples_contrib", "dataset_id", "contributor_id"),
        Index("idx_samples_batch", "dataset_id", "batch_id"),
        Index("idx_samples_sha256", "dataset_id", "image_sha256"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("datasets.dataset_id", ondelete="CASCADE"), nullable=False
    )
    sample_id: Mapped[str] = mapped_column(String(128), nullable=False)
    rel_path: Mapped[str] = mapped_column(String(512), nullable=False)
    image_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    image_phash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    format_ext: Mapped[str | None] = mapped_column(String(16), nullable=True)
    declared_label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    contributor_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    batch_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    quality_metrics_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    anomaly_flag: Mapped[str] = mapped_column(String(32), nullable=False, default="CLEAN")
    risk_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    dataset: Mapped[Dataset] = relationship(back_populates="samples")
