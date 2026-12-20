"""Structured JSON logging with request correlation IDs and secret masking."""

from __future__ import annotations

import contextvars
import json
import logging
import sys
from datetime import datetime, timezone
from typing import Any

request_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")

_SENSITIVE_KEYS = frozenset(
    {
        "authorization",
        "password",
        "password_hash",
        "token",
        "access_token",
        "api_key",
        "secret",
        "auth_secret",
        "private_key",
        "private_key_pem",
    }
)


def mask_sensitive_data(value: Any) -> Any:
    """Recursively redact sensitive fields before emitting structured logs."""
    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for k, v in value.items():
            key_lower = str(k).lower()
            if key_lower in _SENSITIVE_KEYS or "secret" in key_lower or "private_key" in key_lower:
                sanitized[str(k)] = "***REDACTED***"
            else:
                sanitized[str(k)] = mask_sensitive_data(v)
        return sanitized
    if isinstance(value, list):
        return [mask_sensitive_data(item) for item in value]
    return value


class JsonLogFormatter(logging.Formatter):
    """Formats Python LogRecords into single-line UTF-8 JSON payloads."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "request_id": request_id_ctx.get("-"),
            "message": record.getMessage(),
        }
        extra = getattr(record, "extra_fields", None)
        if isinstance(extra, dict):
            payload.update(mask_sensitive_data(extra))
        if record.exc_info:
            payload["exception_type"] = record.exc_info[0].__name__ if record.exc_info[0] else "Error"
        return json.dumps(payload, separators=(",", ":"), ensure_ascii=False)


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure root VISIONTRUST logger for structured stdout JSON logs."""
    logger = logging.getLogger("visiontrust")
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    logger.propagate = False

    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonLogFormatter())
        logger.addHandler(handler)
    return logger
