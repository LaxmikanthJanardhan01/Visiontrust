"""InferenceReceipt and persistent ReceiptNonce repository."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.inference import InferenceReceipt, ReceiptNonce


class InferenceRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add_nonce(self, nonce_record: ReceiptNonce) -> ReceiptNonce:
        self.session.add(nonce_record)
        self.session.flush()
        return nonce_record

    def add_receipt(self, receipt: InferenceReceipt) -> InferenceReceipt:
        self.session.add(receipt)
        self.session.flush()
        return receipt

    def get_receipt(self, receipt_id: str) -> InferenceReceipt | None:
        return self.session.get(InferenceReceipt, receipt_id)

    def get_nonce(self, nonce: str) -> ReceiptNonce | None:
        return self.session.get(ReceiptNonce, nonce)

    def list_stream_receipts(self, stream_id: str) -> list[InferenceReceipt]:
        stmt = (
            select(InferenceReceipt)
            .where(InferenceReceipt.stream_id == stream_id)
            .order_by(InferenceReceipt.seq.asc())
        )
        return list(self.session.scalars(stmt))
