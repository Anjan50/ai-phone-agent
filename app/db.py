"""Tables and session handling. SQLite for local work, PostgreSQL (RDS) in production."""
import uuid
from contextlib import contextmanager
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy import (JSON, Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Table, Text,
                        TypeDecorator, UniqueConstraint, create_engine, inspect, text, true, false)
from sqlalchemy.schema import CreateColumn
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker

from .config import ROOT


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return uuid.uuid4().hex


class UTCDateTime(TypeDecorator):
    """Always timezone-aware UTC, including on SQLite, which drops the offset."""
    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return value.astimezone(timezone.utc) if value else value

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


class Base(DeclarativeBase):
    type_annotation_map = {datetime: UTCDateTime, dict: JSON, list: JSON}


class Business(Base):
    __tablename__ = "businesses"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    type: Mapped[str] = mapped_column(String(20))
    city: Mapped[str] = mapped_column(String(200))
    address: Mapped[str] = mapped_column(String(300), default="")
    timezone: Mapped[str] = mapped_column(String(64))
    phone_number: Mapped[str] = mapped_column(String(20))
    agent_number: Mapped[str] = mapped_column(String(20), unique=True)
    forward_to_human_number: Mapped[str] = mapped_column(String(20), default="")
    notify_number: Mapped[str] = mapped_column(String(20), default="")
    forwarding_mode: Mapped[str] = mapped_column(String(20), default="staff_first")
    staff_ring_by: Mapped[str] = mapped_column(String(20), default="carrier")
    ring_delay_seconds: Mapped[int] = mapped_column(Integer, default=20)
    voice_id: Mapped[str] = mapped_column(String(100), default="")
    voice_id_es: Mapped[str] = mapped_column(String(100), default="")
    language_default: Mapped[str] = mapped_column(String(5), default="en")
    recording_notice: Mapped[dict] = mapped_column(default=dict)
    ai_disclosure: Mapped[dict] = mapped_column(default=dict)
    hours: Mapped[dict] = mapped_column(default=dict)
    booking: Mapped[dict] = mapped_column(default=dict)
    knowledge: Mapped[str] = mapped_column(Text, default="")
    # Set in the owner app. The server defaults fill in rows from before these columns existed.
    spanish: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    record_calls: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    max_minutes: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # 0: the server's limit
    keep_days: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # 0: keep recordings for good
    spots: Mapped[list] = mapped_column(default=list, server_default="[]")  # tables or rooms: name, seats, kind
    offers: Mapped[list] = mapped_column(default=list, server_default="[]")
    menu: Mapped[list] = mapped_column(default=list, server_default="[]")  # pickup menu: name, price
    edited_at: Mapped[datetime | None]  # changed in the app, so loading the YAML file won't overwrite it


user_businesses = Table(
    "user_businesses", Base.metadata,
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("business_id", ForeignKey("businesses.id", ondelete="CASCADE"), primary_key=True))


class User(Base):
    """Someone who signs in to the owner app. See accounts.py."""
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254), unique=True)  # always lower case
    name: Mapped[str] = mapped_column(String(100), default="")
    password_hash: Mapped[str] = mapped_column(String(200), default="")  # empty until they choose one
    session_version: Mapped[int] = mapped_column(Integer, default=1)  # raising it signs them out everywhere
    link_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    link_expires: Mapped[datetime | None]
    last_login_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    businesses: Mapped[list[Business]] = relationship(secondary=user_businesses, lazy="selectin")


class Call(Base):
    __tablename__ = "calls"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    business_id: Mapped[str] = mapped_column(ForeignKey("businesses.id"), index=True)
    provider_call_id: Mapped[str] = mapped_column(String(64), unique=True)
    caller_number: Mapped[str] = mapped_column(String(20), default="", index=True)
    started_at: Mapped[datetime] = mapped_column(default=utcnow, index=True)
    ended_at: Mapped[datetime | None]
    language: Mapped[str] = mapped_column(String(5), default="en")
    outcome: Mapped[str | None] = mapped_column(String(20))  # booked | ordered | info | transferred | dropped
    recording_url: Mapped[str] = mapped_column(String(500), default="")
    transcript: Mapped[list] = mapped_column(default=list)
    summary: Mapped[str] = mapped_column(Text, default="")
    # Working state and guardrails
    next_action: Mapped[str] = mapped_column(String(20), default="hangup")  # hangup | transfer
    transfer_reason: Mapped[str] = mapped_column(Text, default="")
    staff_accepted: Mapped[bool] = mapped_column(Boolean, default=False)
    ai_seconds: Mapped[float] = mapped_column(Float, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0)
    cost_breakdown: Mapped[dict] = mapped_column(default=dict)
    flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    error: Mapped[str] = mapped_column(Text, default="")
    wiped: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())  # past keep_days: words removed

    business: Mapped[Business] = relationship(lazy="joined")
    bookings: Mapped[list["Booking"]] = relationship(back_populates="call", lazy="selectin")
    messages: Mapped[list["Message"]] = relationship(back_populates="call", lazy="selectin")


class Booking(Base):
    __tablename__ = "bookings"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    business_id: Mapped[str] = mapped_column(ForeignKey("businesses.id"), index=True)
    call_id: Mapped[str | None] = mapped_column(ForeignKey("calls.id"), index=True)  # none: added by staff
    guest_name: Mapped[str] = mapped_column(String(200))
    phone: Mapped[str] = mapped_column(String(20), default="")
    party_size_or_nights: Mapped[int] = mapped_column(Integer)
    date: Mapped[date] = mapped_column(Date, index=True)
    time: Mapped[str] = mapped_column(String(5), default="")  # HH:MM local; arrival time for a motel
    guests: Mapped[int | None]
    room_type: Mapped[str] = mapped_column(String(100), default="")
    special_requests: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="confirmed")  # confirmed | cancelled
    sms_status: Mapped[str] = mapped_column(String(200), default="")
    spot: Mapped[str] = mapped_column(String(40), default="", server_default="")  # table or room; "" if none given yet
    created_at: Mapped[datetime] = mapped_column(default=utcnow)

    call: Mapped[Call | None] = relationship(back_populates="bookings")
    business: Mapped[Business] = relationship(lazy="joined")


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    business_id: Mapped[str] = mapped_column(ForeignKey("businesses.id"), index=True)
    call_id: Mapped[str] = mapped_column(ForeignKey("calls.id"), index=True)
    name: Mapped[str] = mapped_column(String(200), default="")
    callback_number: Mapped[str] = mapped_column(String(40), default="")
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    # Follow-up list. The server defaults fill in messages saved before these columns existed.
    kind: Mapped[str] = mapped_column(String(20), default="message", server_default="message")  # message | group | urgent
    subject: Mapped[str] = mapped_column(String(100), default="", server_default="")
    facts: Mapped[dict] = mapped_column(default=dict, server_default="{}")  # group: size, when, occasion
    done_at: Mapped[datetime | None]
    call: Mapped[Call] = relationship(back_populates="messages")


class Caller(Base):
    __tablename__ = "callers"
    __table_args__ = (UniqueConstraint("business_id", "phone_number"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    business_id: Mapped[str] = mapped_column(ForeignKey("businesses.id"))
    phone_number: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(200), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    last_seen: Mapped[datetime] = mapped_column(default=utcnow)
    owner_notes: Mapped[str] = mapped_column(Text, default="", server_default="")
    staff_first: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())


class Gap(Base):
    """Something callers asked that the knowledge doesn't cover."""
    __tablename__ = "gaps"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    business_id: Mapped[str] = mapped_column(ForeignKey("businesses.id"), index=True)
    question: Mapped[str] = mapped_column(String(200))
    language: Mapped[str] = mapped_column(String(5), default="en")
    asked: Mapped[int] = mapped_column(Integer, default=1)
    last_asked: Mapped[datetime] = mapped_column(default=utcnow)
    closed_at: Mapped[datetime | None]  # answered or dismissed by the owner


class Order(Base):
    """A pickup order taken by phone. Always paid at pickup."""
    __tablename__ = "orders"
    __table_args__ = (UniqueConstraint("business_id", "number"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    business_id: Mapped[str] = mapped_column(ForeignKey("businesses.id"), index=True)
    call_id: Mapped[str | None] = mapped_column(ForeignKey("calls.id"), index=True)
    number: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(20), default="")
    items: Mapped[list] = mapped_column(default=list)  # qty, name, note, price
    date: Mapped[date] = mapped_column(Date)
    time: Mapped[str] = mapped_column(String(5))
    stage: Mapped[str] = mapped_column(String(20), default="new")  # new | preparing | ready | collected | cancelled
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    call: Mapped[Call | None] = relationship()


class Database:
    def __init__(self, url: str):
        kwargs = {"pool_pre_ping": True}
        if url.startswith("sqlite:///"):
            Path(url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
            kwargs = {"connect_args": {"timeout": 15}}
        self.engine = create_engine(url, **kwargs)
        self._session = sessionmaker(self.engine, expire_on_commit=False)

    def create_tables(self) -> None:
        """SQLite is for local work and gets the current tables. PostgreSQL gets versioned migrations,
        so an update never loses data. The lock stops two starting copies from migrating at once."""
        if self.engine.dialect.name == "sqlite":
            Base.metadata.create_all(self.engine)
            return self._add_missing_columns()
        from alembic import command
        from alembic.config import Config
        cfg = Config(str(ROOT / "alembic.ini"))
        with self.engine.begin() as c:
            c.execute(text("SELECT pg_advisory_xact_lock(727274)"))
            cfg.attributes["connection"] = c
            command.upgrade(cfg, "head")

    def _add_missing_columns(self) -> None:
        """create_all skips tables that exist, so give an older local file the newer columns."""
        if any(c["name"] == "call_id" and not c["nullable"] for c in inspect(self.engine).get_columns("bookings")):
            self._rebuild_bookings()
        have = {t: {c["name"] for c in inspect(self.engine).get_columns(t)} for t in Base.metadata.tables}
        with self.engine.begin() as c:
            for name, table in Base.metadata.tables.items():
                for col in table.columns:
                    if col.name not in have[name]:
                        c.execute(text(f"ALTER TABLE {name} ADD COLUMN {CreateColumn(col).compile(self.engine)}"))

    def _rebuild_bookings(self) -> None:
        """SQLite can't drop NOT NULL from a column (bookings.call_id), only copy the table."""
        table = Base.metadata.tables["bookings"]
        look = inspect(self.engine)
        names = ", ".join(c["name"] for c in look.get_columns("bookings"))
        with self.engine.begin() as c:
            for index in look.get_indexes("bookings"):
                c.execute(text(f"DROP INDEX {index['name']}"))
            c.execute(text("ALTER TABLE bookings RENAME TO bookings_old"))
            table.create(c)
            c.execute(text(f"INSERT INTO bookings ({names}) SELECT {names} FROM bookings_old"))
            c.execute(text("DROP TABLE bookings_old"))

    def ping(self) -> None:
        with self.engine.connect() as c:
            c.execute(text("SELECT 1"))

    @contextmanager
    def session(self):
        """One transaction: commits on success, rolls back on error."""
        with self._session() as s, s.begin():
            yield s
