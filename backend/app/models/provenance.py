"""Lineage DAG and CustodyRecord ORM models."""

from __future__ import annotations

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.identity import utc_now_iso


class LineageNode(Base):
    __tablename__ = "lineage_nodes"
    __table_args__ = (
        UniqueConstraint("node_type", "ref_id", name="uq_lineage_node_type_ref"),
        CheckConstraint(
            "node_type IN ('contributor','batch','dataset','model','inference','output')",
            name="ck_lineage_node_type",
        ),
        CheckConstraint(
            "disposition IN ('ACCEPT','REVIEW','QUARANTINE','UNAVAILABLE')",
            name="ck_lineage_node_disposition",
        ),
    )

    node_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    node_type: Mapped[str] = mapped_column(String(32), nullable=False)
    ref_id: Mapped[str] = mapped_column(String(128), nullable=False)
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    disposition: Mapped[str] = mapped_column(String(16), nullable=False, default="REVIEW")
    metadata_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    outgoing_edges: Mapped[list["LineageEdge"]] = relationship(
        foreign_keys="LineageEdge.source_node_id",
        back_populates="source_node",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    incoming_edges: Mapped[list["LineageEdge"]] = relationship(
        foreign_keys="LineageEdge.target_node_id",
        back_populates="target_node",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class LineageEdge(Base):
    __tablename__ = "lineage_edges"
    __table_args__ = (
        UniqueConstraint("source_node_id", "target_node_id", "relation", name="uq_lineage_edge"),
        CheckConstraint(
            "relation IN ('CONTAINS_BATCH','SUBMITTED_TO','TRAINED_ON','EVALUATED_WITH','PRODUCED_INFERENCE','DERIVED_FROM')",
            name="ck_lineage_edge_relation",
        ),
        Index("idx_edges_target", "target_node_id"),
    )

    edge_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_node_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("lineage_nodes.node_id", ondelete="CASCADE"), nullable=False
    )
    target_node_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("lineage_nodes.node_id", ondelete="CASCADE"), nullable=False
    )
    relation: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    source_node: Mapped[LineageNode] = relationship(
        foreign_keys=[source_node_id], back_populates="outgoing_edges"
    )
    target_node: Mapped[LineageNode] = relationship(
        foreign_keys=[target_node_id], back_populates="incoming_edges"
    )


class CustodyRecord(Base):
    __tablename__ = "custody_records"
    __table_args__ = (
        UniqueConstraint("chain_id", "hop_index", name="uq_custody_chain_hop"),
        CheckConstraint("hop_index >= 0", name="ck_custody_hop_index"),
        CheckConstraint("asset_type IN ('dataset','model')", name="ck_custody_asset_type"),
        CheckConstraint(
            "stage IN ('data_collection','labelling','curation','training','deployment')",
            name="ck_custody_stage",
        ),
        Index("idx_custody_asset", "asset_type", "asset_id"),
    )

    record_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    chain_id: Mapped[str] = mapped_column(String(64), nullable=False)
    hop_index: Mapped[int] = mapped_column(Integer, nullable=False)
    asset_type: Mapped[str] = mapped_column(String(16), nullable=False)
    asset_id: Mapped[str] = mapped_column(String(64), nullable=False)
    stage: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="RESTRICT"), nullable=False
    )
    input_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    output_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    nonce: Mapped[str] = mapped_column(String(128), nullable=False)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    record_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    signature_hex: Mapped[str] = mapped_column(String(256), nullable=False)
    timestamp_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    actor: Mapped["Actor"] = relationship(back_populates="custody_records")
