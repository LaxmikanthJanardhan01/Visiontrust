"""Controlled local dataset workspace and staging management."""

from __future__ import annotations

import shutil
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from app.core.config import Settings
from app.core.exceptions import InvalidInputError


class DatasetStorageManager:
    """Manages isolated local staging and persistent dataset workspaces under data_dir."""

    def __init__(self, settings: Settings) -> None:
        self.data_root = settings.data_dir.expanduser().resolve()
        self.staging_root = self.data_root / "staging"
        self.datasets_root = self.data_root / "datasets"
        self.staging_root.mkdir(parents=True, exist_ok=True)
        self.datasets_root.mkdir(parents=True, exist_ok=True)

    @contextmanager
    def staging_dir(self) -> Iterator[Path]:
        stage_path = self.staging_root / f"stage_{uuid.uuid4().hex[:12]}"
        stage_path.mkdir(parents=True, exist_ok=True)
        try:
            yield stage_path
        finally:
            shutil.rmtree(stage_path, ignore_errors=True)

    def dataset_workspace(self, dataset_id: str) -> Path:
        if not dataset_id or "/" in dataset_id or "\\" in dataset_id or ".." in dataset_id:
            raise InvalidInputError("Invalid dataset identifier.", code="INVALID_DATASET_ID")
        target = (self.datasets_root / dataset_id).resolve()
        if not target.is_relative_to(self.datasets_root):
            raise InvalidInputError("Dataset path escapes datasets root.", code="PATH_TRAVERSAL_BLOCKED")
        return target

    def promote_staged_files(self, staged_files_dir: Path, dataset_id: str) -> Path:
        """Move validated extracted dataset files from staging into the permanent dataset workspace."""
        target = self.dataset_workspace(dataset_id)
        if target.exists():
            shutil.rmtree(target)
        files_dest = target / "files"
        files_dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(staged_files_dir, files_dest)
        return target

    def delete_dataset_workspace(self, dataset_id: str) -> None:
        target = self.dataset_workspace(dataset_id)
        if target.exists():
            shutil.rmtree(target, ignore_errors=True)
