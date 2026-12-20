"""Dataset and DatasetSample persistence repository."""

from __future__ import annotations

from sqlalchemy import func, select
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

    def get_sample(self, dataset_id: str, sample_id: str) -> DatasetSample | None:
        stmt = select(DatasetSample).where(
            DatasetSample.dataset_id == dataset_id,
            DatasetSample.sample_id == sample_id,
        )
        return self.session.scalar(stmt)

    def delete(self, dataset: Dataset) -> None:
        self.session.delete(dataset)
        self.session.flush()

    def list_samples(self, dataset_id: str) -> list[DatasetSample]:
        stmt = select(DatasetSample).where(DatasetSample.dataset_id == dataset_id).order_by(DatasetSample.id.asc())
        return list(self.session.scalars(stmt))

    def list_samples_paginated(
        self,
        dataset_id: str,
        *,
        anomaly_flag: str | None = None,
        contributor_id: str | None = None,
        batch_id: str | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[DatasetSample], int]:
        filters = [DatasetSample.dataset_id == dataset_id]
        if anomaly_flag:
            filters.append(DatasetSample.anomaly_flag == anomaly_flag)
        if contributor_id:
            filters.append(DatasetSample.contributor_id == contributor_id)
        if batch_id:
            filters.append(DatasetSample.batch_id == batch_id)

        total = int(self.session.scalar(select(func.count()).select_from(DatasetSample).where(*filters)) or 0)
        stmt = (
            select(DatasetSample)
            .where(*filters)
            .order_by(DatasetSample.id.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.session.scalars(stmt)), total

    def list_all(self) -> list[Dataset]:
        return list(self.session.scalars(select(Dataset).order_by(Dataset.created_at_utc.desc())))

    def list_paginated(
        self,
        *,
        disposition: str | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[Dataset], int]:
        filters = []
        if disposition:
            filters.append(Dataset.disposition == disposition)
        if search:
            filters.append(Dataset.name.ilike(f"%{search}%"))

        count_stmt = select(func.count()).select_from(Dataset)
        list_stmt = select(Dataset).order_by(Dataset.created_at_utc.desc())
        if filters:
            count_stmt = count_stmt.where(*filters)
            list_stmt = list_stmt.where(*filters)

        total = int(self.session.scalar(count_stmt) or 0)
        items = list(self.session.scalars(list_stmt.offset((page - 1) * page_size).limit(page_size)))
        return items, total
