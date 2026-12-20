"""FastAPI application entry point for VISIONTRUST backend."""

from __future__ import annotations

import logging
import time
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_v1_router
from app.core.config import Settings, get_settings
from app.core.database import (
    check_database_health,
    create_db_engine,
    create_session_factory,
    table_exists,
    transaction_scope,
)
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging, request_id_ctx
from app.core.offline import disable_offline_strict_mode, enable_offline_strict_mode
from app.repositories.audits import AuditRepository
from app.workers.executor import BoundedJobExecutor


def create_app(settings_override: Settings | None = None) -> FastAPI:
    """Create and configure the VISIONTRUST FastAPI application."""
    settings = settings_override or get_settings()
    logger = configure_logging("DEBUG" if settings.debug else "INFO")

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if settings.offline_strict:
            enable_offline_strict_mode()

        engine = create_db_engine(settings)
        session_factory = create_session_factory(engine)
        executor = BoundedJobExecutor(
            max_workers=settings.max_worker_threads,
            max_queued_jobs=settings.max_queued_jobs,
        )
        recovered = executor.recover_interrupted_jobs()
        recovered_db_runs = 0
        if table_exists(engine, "audit_runs"):
            with transaction_scope(session_factory) as session:
                recovered_db_runs = AuditRepository(session).mark_stale_runs_interrupted()
        db_status = check_database_health(engine)

        app.state.settings = settings
        app.state.db_engine = engine
        app.state.session_factory = session_factory
        app.state.executor = executor

        logger.info(
            "VISIONTRUST backend initialized",
            extra={
                "extra_fields": {
                    "event": "startup",
                    "env": settings.env,
                    "db_dialect": db_status.get("dialect"),
                    "journal_mode": db_status.get("journal_mode"),
                    "foreign_keys": db_status.get("foreign_keys"),
                    "recovered_interrupted_jobs": len(recovered) + recovered_db_runs,
                }
            },
        )
        try:
            yield
        finally:
            executor.shutdown(wait=True)
            engine.dispose()
            if settings.offline_strict:
                disable_offline_strict_mode()
            logger.info(
                "VISIONTRUST backend shutdown complete",
                extra={"extra_fields": {"event": "shutdown"}},
            )

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Trustworthy Computer Vision Integrity Assurance Platform",
        openapi_url=f"{settings.api_v1_prefix}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=settings.cors_allow_credentials,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )

    @app.middleware("http")
    async def request_context_middleware(request: Request, call_next: object) -> Response:
        req_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:12]}"
        token = request_id_ctx.set(req_id)
        started = time.perf_counter()
        try:
            response: Response = await call_next(request)  # type: ignore[operator]
            response.headers["X-Request-ID"] = req_id
            duration_ms = round((time.perf_counter() - started) * 1000.0, 2)
            logging.getLogger("visiontrust.http").info(
                "%s %s -> %s",
                request.method,
                request.url.path,
                response.status_code,
                extra={
                    "extra_fields": {
                        "event": "http_request",
                        "method": request.method,
                        "path": request.url.path,
                        "status_code": response.status_code,
                        "duration_ms": duration_ms,
                    }
                },
            )
            return response
        finally:
            request_id_ctx.reset(token)

    register_exception_handlers(app)
    app.include_router(api_v1_router, prefix=settings.api_v1_prefix)
    return app


app = create_app()
