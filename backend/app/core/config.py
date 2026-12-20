"""Application settings managed via Pydantic v2 BaseSettings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DEV_SECRET_MARKER = "CHANGE_ME_LOCAL_DEV_ONLY_DO_NOT_USE_IN_PRODUCTION"


class Settings(BaseSettings):
    """Typed environment configuration for the VISIONTRUST backend."""

    model_config = SettingsConfigDict(
        env_prefix="VISIONTRUST_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "VISIONTRUST"
    app_version: str = "1.0.0"
    env: Literal["development", "test", "production"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    database_url: str = "sqlite:///./data/visiontrust.db"
    sqlite_busy_timeout_ms: int = Field(default=5000, ge=500, le=60000)

    data_dir: Path = Path("./data")
    secrets_dir: Path = Path("./secrets")
    auth_secret: str = DEFAULT_DEV_SECRET_MARKER

    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://127.0.0.1:5173",
            "http://localhost:5173",
            "http://127.0.0.1:4173",
            "http://localhost:4173",
        ]
    )
    cors_allow_credentials: bool = False
    offline_strict: bool = True

    max_worker_threads: int = Field(default=2, ge=1, le=16)
    max_queued_jobs: int = Field(default=16, ge=1, le=256)
    max_upload_mb: int = Field(default=250, ge=1, le=2048)
    max_extract_files: int = Field(default=10000, ge=10, le=100000)
    max_single_file_mb: int = Field(default=64, ge=1, le=512)
    max_extract_bytes: int = Field(default=1073741824, ge=1048576)
    max_compression_ratio: float = Field(default=100.0, ge=2.0, le=1000.0)
    max_image_pixels: int = Field(default=25000000, ge=10000, le=200000000)
    max_model_mb: int = Field(default=512, ge=1, le=4096)
    max_behavioral_probes: int = Field(default=200, ge=10, le=2000)
    inference_timeout_sec: int = Field(default=15, ge=1, le=300)
    default_access_tier: Literal[0, 1, 2] = 1

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: object) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        if isinstance(value, list):
            return [str(origin).strip() for origin in value if str(origin).strip()]
        raise ValueError("cors_origins must be a comma-separated string or list of origins")

    @field_validator("cors_allow_credentials")
    @classmethod
    def _disallow_wildcard_credentials(cls, value: bool, info: object) -> bool:
        origins = getattr(info, "data", {}).get("cors_origins", [])
        if value and "*" in origins:
            raise ValueError("Wildcard CORS origin '*' cannot be combined with allow_credentials=True")
        return value

    @field_validator("auth_secret")
    @classmethod
    def _validate_auth_secret(cls, value: str, info: object) -> str:
        env_name = getattr(info, "data", {}).get("env", "development")
        if env_name == "production" and (
            not value or value == DEFAULT_DEV_SECRET_MARKER or len(value) < 32
        ):
            raise ValueError(
                "Production mode requires VISIONTRUST_AUTH_SECRET (>= 32 chars) outside source control."
            )
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached runtime settings instance."""
    return Settings()
