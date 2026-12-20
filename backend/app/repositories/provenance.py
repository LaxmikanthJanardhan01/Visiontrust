"""Lineage DAG and CustodyRecord persistence repositories."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.provenance import CustodyRecord, LineageEdge, LineageNode


class LineageRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add_node(self, node: LineageNode) -> LineageNode:
        self.session.add(node)
        self.session.flush()
        return node

    def add_edge(self, edge: LineageEdge) -> LineageEdge:
        self.session.add(edge)
        self.session.flush()
        return edge

    def get_node(self, node_id: str) -> LineageNode | None:
        return self.session.get(LineageNode, node_id)

    def list_edges_from(self, source_node_id: str) -> list[LineageEdge]:
        stmt = select(LineageEdge).where(LineageEdge.source_node_id == source_node_id)
        return list(self.session.scalars(stmt))


class CustodyRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add_record(self, record: CustodyRecord) -> CustodyRecord:
        self.session.add(record)
        self.session.flush()
        return record

    def list_chain(self, chain_id: str) -> list[CustodyRecord]:
        stmt = (
            select(CustodyRecord)
            .where(CustodyRecord.chain_id == chain_id)
            .order_by(CustodyRecord.hop_index.asc())
        )
        return list(self.session.scalars(stmt))
