"""SQLAlchemy 2.0 database engine, session management, and per-connection SQLite integrity."""

from __future__ import annotations

from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from sqlalchemy import Engine, create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import Settings, get_settings


class Base(DeclarativeBase):
    """Base class for future Phase 3 ORM models."""


def _ensure_sqlite_parent_dir(database_url: str) -> None:
    prefix = "sqlite:///"
    if database_url.startswith(prefix):
        raw_path = database_url[len(prefix) :].split("?", 1)[0]
        if raw_path and raw_path != ":memory:":
            Path(raw_path).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(settings: Settings) -> Engine:
    """Create a SQLAlchemy 2.0 engine with per-connection SQLite integrity PRAGMAs."""
    _ensure_sqlite_parent_dir(settings.database_url)
    is_sqlite = settings.database_url.startswith("sqlite")
    connect_args: dict[str, Any] = {"check_same_thread": False} if is_sqlite else {}
    engine = create_engine(
        settings.database_url,
        connect_args=connect_args,
        pool_pre_ping=True,
        future=True,
    )

    if is_sqlite:

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragmas(dbapi_connection: Any, _connection_record: Any) -> None:
            cursor = dbapi_connection.cursor()
            try:
                cursor.execute("PRAGMA foreign_keys = ON;")
                cursor.execute("PRAGMA journal_mode = WAL;")
                cursor.execute("PRAGMA synchronous = FULL;")
                cursor.execute(f"PRAGMA busy_timeout = {int(settings.sqlite_busy_timeout_ms)};")
            finally:
                cursor.close()

    return engine


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    """Build a SQLAlchemy session factory bound to the given engine."""
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def check_database_health(engine: Engine) -> dict[str, Any]:
    """Run a lightweight connectivity check and read effective SQLite pragmas."""
    with engine.connect() as conn:
        ping = conn.execute(text("SELECT 1")).scalar_one()
        is_sqlite = engine.dialect.name == "sqlite"
        if not is_sqlite:
            return {"connected": ping == 1, "dialect": engine.dialect.name}

        journal_mode = conn.execute(text("PRAGMA journal_mode;")).scalar_one()
        foreign_keys = conn.execute(text("PRAGMA foreign_keys;")).scalar_one()
        busy_timeout = conn.execute(text("PRAGMA busy_timeout;")).scalar_one()
        synchronous = conn.execute(text("PRAGMA synchronous;")).scalar_one()
        return {
            "connected": ping == 1,
            "dialect": "sqlite",
            "journal_mode": str(journal_mode),
            "foreign_keys": bool(foreign_keys),
            "busy_timeout_ms": int(busy_timeout),
            "synchronous": int(synchronous),
        }


def get_db_session(session_factory: sessionmaker[Session]) -> Generator[Session, None, None]:
    """Yield a managed SQLAlchemy session and guarantee cleanup."""
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@contextmanager
def transaction_scope(session_factory: sessionmaker[Session]) -> Generator[Session, None, None]:
    """Provide an atomic commit/rollback transaction boundary around SQLAlchemy writes."""
    session = session_factory()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def table_exists(engine: Engine, table_name: str) -> bool:
    """Return True when the requested table exists in the configured database."""
    return inspect(engine).has_table(table_name)


def default_engine() -> Engine:
    return create_db_engine(get_settings())
