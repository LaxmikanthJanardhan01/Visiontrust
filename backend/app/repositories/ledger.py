"""Append-only LedgerBlock and MerkleCheckpoint persistence repository."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ledger import LedgerBlock, MerkleCheckpoint


class LedgerRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def append_block(self, block: LedgerBlock) -> LedgerBlock:
        self.session.add(block)
        self.session.flush()
        return block

    def get_block(self, block_index: int) -> LedgerBlock | None:
        return self.session.get(LedgerBlock, block_index)

    def list_blocks(self) -> list[LedgerBlock]:
        return list(self.session.scalars(select(LedgerBlock).order_by(LedgerBlock.block_index.asc())))

    def add_checkpoint(self, checkpoint: MerkleCheckpoint) -> MerkleCheckpoint:
        self.session.add(checkpoint)
        self.session.flush()
        return checkpoint

    def get_checkpoint(self, checkpoint_id: str) -> MerkleCheckpoint | None:
        return self.session.get(MerkleCheckpoint, checkpoint_id)
