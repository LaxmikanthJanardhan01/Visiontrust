"""Model Registry persistence repository."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.model_registry import RegisteredModel


class ModelRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, model: RegisteredModel) -> RegisteredModel:
        self.session.add(model)
        self.session.flush()
        return model

    def get(self, model_id: str) -> RegisteredModel | None:
        return self.session.get(RegisteredModel, model_id)

    def get_by_name_version(self, name: str, version: str) -> RegisteredModel | None:
        stmt = select(RegisteredModel).where(RegisteredModel.name == name, RegisteredModel.version == version)
        return self.session.scalar(stmt)

    def list_all(self) -> list[RegisteredModel]:
        return list(self.session.scalars(select(RegisteredModel).order_by(RegisteredModel.registered_at_utc.desc())))
