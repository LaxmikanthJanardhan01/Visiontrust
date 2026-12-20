"""InferenceReceipt and persistent ReceiptNonce ORM models."""

from __future__ import annotations

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.identity import utc_now_iso


class ReceiptNonce(Base):
    __tablename__ = "receipt_nonces"
    __table_args__ = (
        UniqueConstraint("stream_id", "seq", name="uq_receipt_nonces_stream_seq"),
        CheckConstraint(
            "status IN ('ISSUED','AUTHENTICATED','REPLAY_BLOCKED')",
            name="ck_receipt_nonces_status",
        ),
        CheckConstraint("verification_count >= 0", name="ck_receipt_nonces_count"),
    )

    nonce: Mapped[str] = mapped_column(String(128), primary_key=True)
    receipt_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    stream_id: Mapped[str] = mapped_column(String(128), nullable=False)
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    binding_hash_sha256: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ISSUED")
    verification_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    issued_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)
    authenticated_at_utc: Mapped[str | None] = mapped_column(String(64), nullable=True)

    receipt: Mapped["InferenceReceipt | None"] = relationship(back_populates="nonce_record")


class InferenceReceipt(Base):
    __tablename__ = "inference_receipts"
    __table_args__ = (
        UniqueConstraint("stream_id", "seq", name="uq_inference_receipts_stream_seq"),
        Index("idx_receipts_model", "model_id"),
        Index("idx_receipts_ts", "timestamp_utc"),
    )

    receipt_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    stream_id: Mapped[str] = mapped_column(String(128), nullable=False)
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    model_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("models_registry.model_id", ondelete="RESTRICT"), nullable=False
    )
    input_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    input_phash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    model_digest_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    preproc_config_json: Mapped[str] = mapped_column(Text, nullable=False)
    preproc_config_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    inference_config_json: Mapped[str] = mapped_column(Text, nullable=False)
    inference_config_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    output_json: Mapped[str] = mapped_column(Text, nullable=False)
    output_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    nonce: Mapped[str] = mapped_column(
        String(128), ForeignKey("receipt_nonces.nonce", ondelete="RESTRICT"), nullable=False, unique=True
    )
    prev_receipt_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    receipt_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    signer_actor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="RESTRICT"), nullable=False
    )
    signature_hex: Mapped[str] = mapped_column(String(256), nullable=False)
    timestamp_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    model: Mapped["RegisteredModel"] = relationship(back_populates="inference_receipts")
    nonce_record: Mapped[ReceiptNonce] = relationship(back_populates="receipt")
    signer_actor: Mapped["Actor"] = relationship(back_populates="inference_receipts")
