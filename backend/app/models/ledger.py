"""Append-only LedgerBlock (with SQLite protection triggers), MerkleCheckpoint, and Report ORM models."""

from __future__ import annotations

from sqlalchemy import DDL, CheckConstraint, ForeignKey, Integer, String, Text, event
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.identity import utc_now_iso


class LedgerBlock(Base):
    __tablename__ = "ledger_blocks"
    __table_args__ = (CheckConstraint("block_index >= 0", name="ck_ledger_block_index"),)

    block_index: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    timestamp_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    asset_ref: Mapped[str] = mapped_column(String(128), nullable=False)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    signer_actor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="RESTRICT"), nullable=False
    )
    signature_hex: Mapped[str] = mapped_column(String(256), nullable=False)
    block_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)

    signer_actor: Mapped["Actor"] = relationship(back_populates="ledger_blocks")


_prevent_ledger_update_ddl = DDL(
    """
    CREATE TRIGGER IF NOT EXISTS prevent_ledger_blocks_update
    BEFORE UPDATE ON ledger_blocks
    BEGIN
        SELECT RAISE(ABORT, 'ledger_blocks is append-only; UPDATE prohibited');
    END;
    """
)
_prevent_ledger_delete_ddl = DDL(
    """
    CREATE TRIGGER IF NOT EXISTS prevent_ledger_blocks_delete
    BEFORE DELETE ON ledger_blocks
    BEGIN
        SELECT RAISE(ABORT, 'ledger_blocks is append-only; DELETE prohibited');
    END;
    """
)

event.listen(LedgerBlock.__table__, "after_create", _prevent_ledger_update_ddl.execute_if(dialect="sqlite"))
event.listen(LedgerBlock.__table__, "after_create", _prevent_ledger_delete_ddl.execute_if(dialect="sqlite"))


class MerkleCheckpoint(Base):
    __tablename__ = "merkle_checkpoints"
    __table_args__ = (
        CheckConstraint("leaf_count >= 1", name="ck_merkle_leaf_count"),
        CheckConstraint("last_block_index >= first_block_index", name="ck_merkle_block_range"),
    )

    checkpoint_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    first_block_index: Mapped[int] = mapped_column(
        Integer, ForeignKey("ledger_blocks.block_index", ondelete="RESTRICT"), nullable=False
    )
    last_block_index: Mapped[int] = mapped_column(
        Integer, ForeignKey("ledger_blocks.block_index", ondelete="RESTRICT"), nullable=False
    )
    leaf_count: Mapped[int] = mapped_column(Integer, nullable=False)
    merkle_root: Mapped[str] = mapped_column(String(64), nullable=False)
    signed_by_actor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="RESTRICT"), nullable=False
    )
    signature_hex: Mapped[str] = mapped_column(String(256), nullable=False)
    exported_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    first_block: Mapped[LedgerBlock] = relationship(foreign_keys=[first_block_index])
    last_block: Mapped[LedgerBlock] = relationship(foreign_keys=[last_block_index])
    signer_actor: Mapped["Actor"] = relationship(foreign_keys=[signed_by_actor_id])


class Report(Base):
    __tablename__ = "reports"
    __table_args__ = (
        CheckConstraint(
            "overall_disposition IN ('ACCEPT','REVIEW','QUARANTINE')",
            name="ck_reports_disposition",
        ),
    )

    report_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("audit_runs.run_id", ondelete="RESTRICT"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    overall_disposition: Mapped[str] = mapped_column(String(16), nullable=False)
    passport_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    passport_json: Mapped[str] = mapped_column(Text, nullable=False)
    passport_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    signer_actor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="RESTRICT"), nullable=False
    )
    signature_hex: Mapped[str] = mapped_column(String(256), nullable=False)
    pdf_blob_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    audit_run: Mapped["AuditRun"] = relationship(back_populates="reports")
    signer_actor: Mapped["Actor"] = relationship(foreign_keys=[signer_actor_id])
