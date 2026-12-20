"""Dataset and DatasetSample persistence repository."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.dataset import Dataset, DatasetSample


class DatasetRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, dataset: Dataset) -> Dataset:
        self.session.add(dataset)
        self.session.flush()
        return dataset

    def add_sample(self, sample: DatasetSample) -> DatasetSample:
        self.session.add(sample)
        self.session.flush()
        return sample

    def get(self, dataset_id: str) -> Dataset | None:
        return self.session.get(Dataset, dataset_id)

    def list_samples(self, dataset_id: str) -> list[DatasetSample]:
        stmt = select(DatasetSample).where(DatasetSample.dataset_id == dataset_id).order_by(DatasetSample.id.asc())
        return list(self.session.scalars(stmt))

    def list_all(self) -> list[Dataset]:
        return list(self.session.scalars(select(Dataset).order_by(Dataset.created_at_utc.desc())))
