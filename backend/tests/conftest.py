"""Shared pytest fixtures for VISIONTRUST Phase 2 foundation tests."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.core.config import Settings


@pytest.fixture()
def temp_settings(tmp_path: Path) -> Settings:
    db_file = tmp_path / "visiontrust_test.db"
    return Settings(
        env="test",
        debug=True,
        database_url=f"sqlite:///{db_file.as_posix()}",
        sqlite_busy_timeout_ms=5000,
        data_dir=tmp_path / "data",
        secrets_dir=tmp_path / "secrets",
        offline_strict=True,
        max_worker_threads=2,
        max_queued_jobs=2,
    )
