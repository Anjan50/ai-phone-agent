"""Owner accounts: passwords, one-time links and which businesses each person may see.

The operator's own dashboard keeps using ADMIN_PASSWORD. Owners never can: their sessions are separate.
"""
import hashlib
import hmac
import re
import secrets
import threading
import time
from datetime import timedelta

from sqlalchemy import select

from .db import Business, Database, User, utcnow

EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
LINK_DAYS = 7
MIN_PASSWORD = 10
_hashing = threading.Semaphore(2)  # each hash takes 32 MB, so a burst of sign-ins can't starve live calls


def _scrypt(password: str, salt: bytes) -> bytes:
    with _hashing:
        return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=2**26)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${_scrypt(password, salt).hex()}"


def password_matches(password: str, stored: str) -> bool:
    salt, _, digest = (stored or "00$").partition("$")  # no account: do the same work, so timing says nothing
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)).hex(), digest)


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class Guard:
    """Slows down password guessing. Kept in memory: one server, and a restart only forgives misses."""

    def __init__(self, seconds: int = 900):
        self.seconds, self.misses = seconds, {}

    def _recent(self, key: str) -> list[float]:
        return [t for t in self.misses.get(key, []) if time.monotonic() - t < self.seconds]

    def blocked(self, limits: dict[str, int]) -> bool:
        return any(len(self._recent(k)) >= n for k, n in limits.items())

    def missed(self, limits: dict[str, int]) -> None:
        if len(self.misses) > 10_000:
            self.misses = {k: v for k in list(self.misses) if (v := self._recent(k))}
        for k in limits:
            self.misses[k] = [*self._recent(k), time.monotonic()]

    def passed(self, key: str) -> None:
        self.misses.pop(key, None)


class Accounts:
    def __init__(self, db: Database):
        self.db = db

    def all(self) -> list[User]:
        with self.db.session() as s:
            return list(s.scalars(select(User).order_by(User.email)))

    def get(self, user_id: str) -> User | None:
        with self.db.session() as s:
            return s.get(User, user_id)

    def save(self, email: str, name: str, business_ids: list[str]) -> User:
        """Adds an account, or changes the name and businesses of the one with this email."""
        email = email.strip().lower()
        if not EMAIL.match(email) or len(email) > 254:
            raise ValueError("That email address doesn't look right.")
        with self.db.session() as s:
            found = list(s.scalars(select(Business).where(Business.id.in_(business_ids))))
            if not found:
                raise ValueError("Choose at least one business.")
            u = s.scalar(select(User).where(User.email == email))
            if not u:
                u = User(email=email)
                s.add(u)
            u.name, u.businesses = name.strip()[:100], found
            s.flush()
            return u

    def delete(self, user_id: str) -> None:
        with self.db.session() as s:
            if u := s.get(User, user_id):
                s.delete(u)

    def new_link(self, user_id: str) -> str | None:
        """A token to choose a password with, once. Making another cancels the one before."""
        token = secrets.token_urlsafe(32)
        with self.db.session() as s:
            u = s.get(User, user_id)
            if not u:
                return None
            u.link_hash, u.link_expires = _digest(token), utcnow() + timedelta(days=LINK_DAYS)
        return token

    def _by_link(self, s, token: str) -> User | None:
        # with_for_update: two people opening one link at once can't both use it.
        u = s.scalar(select(User).where(User.link_hash == _digest(token)).with_for_update())
        return u if u and u.link_expires and u.link_expires > utcnow() else None

    def link_email(self, token: str) -> str | None:
        with self.db.session() as s:
            u = self._by_link(s, token)
            return u.email if u else None

    def set_password(self, token: str, password: str) -> User | None:
        """Uses up the link and signs the person out everywhere else."""
        hashed = hash_password(password)
        with self.db.session() as s:
            u = self._by_link(s, token)
            if u:
                u.password_hash, u.link_hash, u.link_expires = hashed, None, None
                u.session_version += 1
                u.last_login_at = utcnow()
            return u

    def sign_in(self, email: str, password: str) -> User | None:
        with self.db.session() as s:
            u = s.scalar(select(User).where(User.email == email.strip().lower()))
        if not password_matches(password, u.password_hash if u else ""):
            return None
        with self.db.session() as s:
            s.get(User, u.id).last_login_at = utcnow()
        return u
