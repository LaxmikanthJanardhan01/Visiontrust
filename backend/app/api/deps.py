"""Shared FastAPI dependencies."""

from __future__ import annotations

from collections.abc import Generator

from fastapi import Request
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.workers.executor import BoundedJobExecutor


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_db_engine(request: Request) -> Engine:
    return request.app.state.db_engine


def get_session_factory(request: Request) -> sessionmaker[Session]:
    return request.app.state.session_factory


def get_db(request: Request) -> Generator[Session, None, None]:
    session = request.app.state.session_factory()
    try:
        yield session
    finally:
        session.close()


def get_executor(request: Request) -> BoundedJobExecutor:
    return request.app.state.executor
