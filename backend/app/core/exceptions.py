"""Standard exception hierarchy and uniform FastAPI error handlers."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import request_id_ctx

logger = logging.getLogger("visiontrust.exceptions")


class VisionTrustError(Exception):
    """Base application exception rendered into the uniform error envelope."""

    def __init__(
        self,
        *,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        code: str = "APPLICATION_ERROR",
        message: str,
        detail: Any = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.detail = detail


class InvalidInputError(VisionTrustError):
    def __init__(self, message: str, *, code: str = "INVALID_INPUT", detail: Any = None) -> None:
        super().__init__(status_code=status.HTTP_400_BAD_REQUEST, code=code, message=message, detail=detail)


class UnauthorizedError(VisionTrustError):
    def __init__(self, message: str = "Authentication required.", *, code: str = "UNAUTHORIZED") -> None:
        super().__init__(status_code=status.HTTP_401_UNAUTHORIZED, code=code, message=message)


class ForbiddenError(VisionTrustError):
    def __init__(self, message: str = "Insufficient permissions.", *, code: str = "FORBIDDEN") -> None:
        super().__init__(status_code=status.HTTP_403_FORBIDDEN, code=code, message=message)


class NotFoundError(VisionTrustError):
    def __init__(self, message: str, *, code: str = "NOT_FOUND") -> None:
        super().__init__(status_code=status.HTTP_404_NOT_FOUND, code=code, message=message)


class QueueFullError(VisionTrustError):
    def __init__(self, message: str = "Worker queue capacity reached; try again later.") -> None:
        super().__init__(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="JOB_QUEUE_FULL",
            message=message,
        )


class CanonicalizationError(VisionTrustError):
    def __init__(self, message: str) -> None:
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            code="CANONICALIZATION_ERROR",
            message=message,
        )


class CryptographicError(VisionTrustError):
    def __init__(self, message: str, *, code: str = "CRYPTOGRAPHIC_ERROR") -> None:
        super().__init__(status_code=status.HTTP_400_BAD_REQUEST, code=code, message=message)


class OfflineViolationError(VisionTrustError):
    def __init__(self, host: str) -> None:
        super().__init__(
            status_code=status.HTTP_403_FORBIDDEN,
            code="OFFLINE_EGRESS_BLOCKED",
            message=f"Outbound network connection blocked in offline-strict mode: {host}",
        )


def _error_payload(code: str, message: str, detail: Any = None) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "detail": detail,
            "request_id": request_id_ctx.get("-"),
        }
    }


def register_exception_handlers(app: FastAPI) -> None:
    """Attach consistent JSON error handlers across all routes."""

    @app.exception_handler(VisionTrustError)
    async def _handle_domain_error(_request: Request, exc: VisionTrustError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(exc.code, exc.message, exc.detail),
        )

    @app.exception_handler(RequestValidationError)
    async def _handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        sanitized_errors = [
            {"loc": list(err.get("loc", [])), "msg": err.get("msg", "Invalid value"), "type": err.get("type", "")}
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content=_error_payload("VALIDATION_ERROR", "Request payload validation failed.", sanitized_errors),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _handle_http_error(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = f"HTTP_{exc.status_code}"
        msg = exc.detail if isinstance(exc.detail, str) else "HTTP error."
        return JSONResponse(status_code=exc.status_code, content=_error_payload(code, msg))

    @app.exception_handler(Exception)
    async def _handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception(
            "Unhandled server exception on %s %s",
            request.method,
            request.url.path,
            extra={"extra_fields": {"event": "unhandled_exception", "error_class": type(exc).__name__}},
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_payload("INTERNAL_ERROR", "An internal server error occurred."),
        )
