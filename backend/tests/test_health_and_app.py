"""Tests for FastAPI startup, versioning, CORS, logging redaction, and health check."""

from __future__ import annotations

import logging

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.logging import mask_sensitive_data
from app.main import create_app


def test_health_endpoint_reports_sqlite_wal_and_foundation(temp_settings: Settings) -> None:
    app = create_app(settings_override=temp_settings)
    with TestClient(app) as client:
        response = client.get("/api/v1/health", headers={"Origin": "http://127.0.0.1:5173"})
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:5173"
        assert "X-Request-ID" in response.headers

        body = response.json()
        assert body["status"] == "ok"
        assert body["app_name"] == "VISIONTRUST"
        assert body["api_prefix"] == "/api/v1"
        assert body["offline_strict"] is True
        assert body["database"]["connected"] is True
        assert body["database"]["dialect"] == "sqlite"
        assert body["database"]["journal_mode"] == "wal"
        assert body["database"]["foreign_keys"] is True
        assert body["database"]["busy_timeout_ms"] == 5000
        assert body["workers"]["max_workers"] == 2
        assert body["workers"]["max_queued_jobs"] == 2
        assert body["access_tier"]["default_tier"] == 1


def test_standard_error_envelope_on_unknown_route(temp_settings: Settings) -> None:
    app = create_app(settings_override=temp_settings)
    with TestClient(app) as client:
        response = client.get("/api/v1/does-not-exist", headers={"X-Request-ID": "req_custom_test"})
        assert response.status_code == 404
        assert response.headers["X-Request-ID"] == "req_custom_test"
        body = response.json()
        assert body["error"]["code"] == "HTTP_404"
        assert body["error"]["request_id"] == "req_custom_test"


def test_production_rejects_default_dev_secret(temp_settings: Settings) -> None:
    try:
        Settings(env="production", auth_secret=temp_settings.auth_secret)
    except ValueError as exc:
        assert "VISIONTRUST_AUTH_SECRET" in str(exc)
    else:
        raise AssertionError("Expected production Settings validation to reject default dev secret.")


def test_logging_redacts_secrets() -> None:
    masked = mask_sensitive_data(
        {
            "actor_id": "act-01",
            "authorization": "Bearer supersecret",
            "nested": {"private_key_pem": "-----BEGIN PRIVATE KEY-----", "safe": "ok"},
        }
    )
    assert masked["actor_id"] == "act-01"
    assert masked["authorization"] == "***REDACTED***"
    assert masked["nested"]["private_key_pem"] == "***REDACTED***"
    assert masked["nested"]["safe"] == "ok"
    assert logging.getLogger("visiontrust").name == "visiontrust"
