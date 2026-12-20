"""Model Registry ORM model."""

from __future__ import annotations

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.identity import utc_now_iso


class RegisteredModel(Base):
    __tablename__ = "models_registry"
    __table_args__ = (
        UniqueConstraint("name", "version", name="uq_model_name_version"),
        CheckConstraint(
            "format IN ('onnx','safetensors','torchscript','pytorch_state_dict')",
            name="ck_models_format",
        ),
        CheckConstraint("declared_access_tier IN (0,1,2)", name="ck_models_access_tier"),
        CheckConstraint(
            "status IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE')",
            name="ck_models_status",
        ),
        Index("idx_models_sha256", "file_sha256"),
    )

    model_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    version: Mapped[str] = mapped_column(String(64), nullable=False)
    format: Mapped[str] = mapped_column(String(32), nullable=False)
    file_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    pinned_trusted_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    weight_digest_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    graph_hash_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    declared_access_tier: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    input_shape_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    output_classes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fingerprint_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    storage_blob_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="REVIEW")
    registered_by_actor: Mapped[str] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="RESTRICT"), nullable=False
    )
    registered_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    registrar: Mapped["Actor"] = relationship(back_populates="registered_models")
    audit_runs: Mapped[list["AuditRun"]] = relationship(
        back_populates="model", passive_deletes="all"
    )
    inference_receipts: Mapped[list["InferenceReceipt"]] = relationship(
        back_populates="model", passive_deletes="all"
    )
