"""Identity repositories for actors, users, and API keys."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.identity import Actor, ApiKey, User


class ActorRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, actor: Actor) -> Actor:
        self.session.add(actor)
        self.session.flush()
        return actor

    def get(self, actor_id: str) -> Actor | None:
        return self.session.get(Actor, actor_id)

    def get_by_fingerprint(self, public_key_sha256: str) -> Actor | None:
        stmt = select(Actor).where(Actor.public_key_sha256 == public_key_sha256)
        return self.session.scalar(stmt)

    def list_all(self) -> list[Actor]:
        return list(self.session.scalars(select(Actor).order_by(Actor.created_at_utc.asc())))


class UserRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, user: User) -> User:
        self.session.add(user)
        self.session.flush()
        return user

    def get(self, user_id: str) -> User | None:
        return self.session.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        return self.session.scalar(select(User).where(User.email == email.lower()))


class ApiKeyRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, api_key: ApiKey) -> ApiKey:
        self.session.add(api_key)
        self.session.flush()
        return api_key

    def get_by_hash(self, key_hash_sha256: str) -> ApiKey | None:
        return self.session.scalar(select(ApiKey).where(ApiKey.key_hash_sha256 == key_hash_sha256))
