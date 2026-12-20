"""Identity and access control ORM models: actors, users, and API keys."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Actor(Base):
    __tablename__ = "actors"
    __table_args__ = (
        CheckConstraint(
            "role IN ('admin','auditor','contributor','model_authority','verifier')",
            name="ck_actors_role",
        ),
        CheckConstraint("status IN ('ACTIVE','REVOKED')", name="ck_actors_status"),
    )

    actor_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    public_key_pem: Mapped[str] = mapped_column(Text, nullable=False)
    public_key_sha256: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="ACTIVE")
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    users: Mapped[list["User"]] = relationship(back_populates="actor", passive_deletes=True)
    registered_models: Mapped[list["RegisteredModel"]] = relationship(
        back_populates="registrar", passive_deletes="all"
    )
    custody_records: Mapped[list["CustodyRecord"]] = relationship(
        back_populates="actor", passive_deletes="all"
    )
    inference_receipts: Mapped[list["InferenceReceipt"]] = relationship(
        back_populates="signer_actor", passive_deletes="all"
    )
    ledger_blocks: Mapped[list["LedgerBlock"]] = relationship(
        back_populates="signer_actor", passive_deletes="all"
    )


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('admin','auditor','contributor','model_authority','verifier')",
            name="ck_users_role",
        ),
        CheckConstraint("status IN ('ACTIVE','DISABLED')", name="ck_users_status"),
        Index("idx_users_email", "email", unique=True),
    )

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    actor_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("actors.actor_id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="ACTIVE")
    last_active_utc: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    actor: Mapped[Actor | None] = relationship(back_populates="users")
    api_keys: Mapped[list["ApiKey"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class ApiKey(Base):
    __tablename__ = "api_keys"
    __table_args__ = (
        CheckConstraint(
            "role IN ('admin','auditor','contributor','model_authority','verifier')",
            name="ck_api_keys_role",
        ),
        CheckConstraint("status IN ('ACTIVE','REVOKED')", name="ck_api_keys_status"),
        Index("idx_api_keys_user", "user_id"),
    )

    key_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False
    )
    label: Mapped[str] = mapped_column(String(200), nullable=False)
    key_prefix: Mapped[str] = mapped_column(String(32), nullable=False)
    key_hash_sha256: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="ACTIVE")
    last_used_utc: Mapped[str | None] = mapped_column(String(64), nullable=True)
    expires_at_utc: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at_utc: Mapped[str] = mapped_column(String(64), nullable=False, default=utc_now_iso)

    user: Mapped[User] = relationship(back_populates="api_keys")
