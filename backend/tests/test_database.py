"""Tests for SQLAlchemy 2.0 SQLite WAL configuration, per-connection pragmas, and concurrency."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import text

from app.core.config import Settings
from app.core.database import check_database_health, create_db_engine, create_session_factory


def test_sqlite_pragmas_enforced_per_connection(temp_settings: Settings) -> None:
    engine = create_db_engine(temp_settings)
    try:
        health = check_database_health(engine)
        assert health["connected"] is True
        assert health["journal_mode"] == "wal"
        assert health["foreign_keys"] is True
        assert health["busy_timeout_ms"] == 5000
        assert health["synchronous"] >= 2

        with engine.connect() as conn2:
            fk = conn2.execute(text("PRAGMA foreign_keys;")).scalar_one()
            assert fk == 1
    finally:
        engine.dispose()


def test_concurrent_sqlite_reads_and_writes(temp_settings: Settings) -> None:
    engine = create_db_engine(temp_settings)
    session_factory = create_session_factory(engine)
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "CREATE TABLE IF NOT EXISTS _foundation_concurrency_probe ("
                    "id INTEGER PRIMARY KEY AUTOINCREMENT, worker_id INTEGER NOT NULL, val TEXT NOT NULL)"
                )
            )

        def write_row(worker_id: int) -> int:
            with session_factory() as session:
                session.execute(
                    text("INSERT INTO _foundation_concurrency_probe (worker_id, val) VALUES (:wid, :val)"),
                    {"wid": worker_id, "val": f"item-{worker_id}"},
                )
                session.commit()
            return worker_id

        def read_count() -> int:
            with session_factory() as session:
                return int(session.execute(text("SELECT COUNT(*) FROM _foundation_concurrency_probe")).scalar_one())

        with ThreadPoolExecutor(max_workers=6) as pool:
            write_futures = [pool.submit(write_row, i) for i in range(20)]
            read_futures = [pool.submit(read_count) for _ in range(20)]
            for wf in write_futures:
                wf.result(timeout=10)
            for rf in read_futures:
                count = rf.result(timeout=10)
                assert 0 <= count <= 20

        assert read_count() == 20
    finally:
        engine.dispose()
