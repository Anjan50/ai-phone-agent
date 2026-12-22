"""All database reads and writes. Synchronous; async code calls it through asyncio.to_thread."""
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select
from sqlalchemy.orm import joinedload

from .business import is_open_at
from .db import Booking, Business, Call, Caller, Database, Message, utcnow

E164 = re.compile(r"^\+[1-9]\d{7,14}$")
ANONYMOUS = {"+266696687", "+7378742833", "+2562533", "+8656696"}  # Twilio's codes for hidden caller ID


class BookingError(Exception):
    """Message is written for the agent, which explains it to the caller."""


def normalize_phone(raw: str) -> str:
    """E.164, or "" if it isn't a usable number. Ten digits are taken as US/Canada."""
    raw = (raw or "").strip()
    if raw in ANONYMOUS:
        return ""
    digits = re.sub(r"\D", "", raw)
    if not raw.startswith("+"):
        digits = {10: "1" + digits, 11: digits if digits.startswith("1") else ""}.get(len(digits), "")
    number = "+" + digits
    return number if E164.match(number) else ""


def check_booking(b: Business, k: Booking, now: datetime) -> None:
    """Rules that need no database. `now` is naive local time."""
    rules = b.booking
    size = k.party_size_or_nights
    if size < 1:
        raise BookingError("The size must be at least 1.")
    if size > rules["max_size"]:
        raise BookingError(f"Over the limit of {rules['max_size']} the assistant may book. Offer to transfer to staff.")
    if k.date < now.date():
        raise BookingError(f"{k.date} is in the past. Today is {now:%Y-%m-%d}.")
    if k.date > now.date() + timedelta(days=rules["max_days_ahead"]):
        raise BookingError(f"Bookings open at most {rules['max_days_ahead']} days ahead.")
    if b.type == "restaurant" and not k.time:
        raise BookingError("A time is required.")
    if k.time:
        when = datetime.combine(k.date, datetime.strptime(k.time, "%H:%M").time())
        if when < now:
            raise BookingError("That time has already passed today.")
        margin = rules.get("last_seating_minutes_before_close", 0) if b.type == "restaurant" else 0
        if not is_open_at(b, when, margin):
            raise BookingError(
                "Closed at that time, or too close to closing. Check HOURS and suggest another time."
                if b.type == "restaurant" else
                "The front desk is closed at that arrival time. Offer another time or staff.")


def _check_capacity(s, b: Business, k: Booking) -> None:
    capacity = b.booking.get("capacity")
    if not capacity:
        return
    active = select(Booking).where(Booking.business_id == b.id, Booking.status == "confirmed")
    if b.type == "restaurant":
        def mins(t):
            return int(t[:2]) * 60 + int(t[3:])
        window = b.booking.get("seating_minutes", 90)
        taken = sum(x.party_size_or_nights for x in s.scalars(active.where(Booking.date == k.date))
                    if abs(mins(x.time) - mins(k.time)) < window)
        if taken + k.party_size_or_nights > capacity:
            raise BookingError("No space left around that time. Suggest another time or offer staff.")
        return
    nights = {k.date + timedelta(days=i) for i in range(k.party_size_or_nights)}
    others = s.scalars(active.where(Booking.date <= max(nights),
                                    Booking.date > min(nights) - timedelta(days=b.booking["max_size"]))).all()
    for night in sorted(nights):
        if sum(x.date <= night < x.date + timedelta(days=x.party_size_or_nights) for x in others) >= capacity:
            raise BookingError(f"No rooms left for the night of {night}. Suggest other dates or offer staff.")


class Store:
    def __init__(self, db: Database):
        self.db = db

    # ---- Businesses and calls ----
    def business_for_number(self, agent_number: str) -> Business | None:
        with self.db.session() as s:
            return s.scalar(select(Business).where(Business.agent_number == agent_number))

    def business(self, business_id: str) -> Business | None:
        with self.db.session() as s:
            return s.get(Business, business_id)

    def businesses(self) -> list[Business]:
        with self.db.session() as s:
            return list(s.scalars(select(Business).order_by(Business.name)))

    def open_call(self, b: Business, provider_call_id: str, caller: str, flag_at: int = 0,
                  simulated: bool = False) -> tuple[Call, int]:
        """Create the call record (or return it, if Twilio retried the webhook), with how many
        fruitless calls this number made in the last 24 hours."""
        caller = normalize_phone(caller)
        if caller in (b.phone_number, b.agent_number):  # some carriers send the forwarding line's ID
            caller = ""
        with self.db.session() as s:
            repeats = 0
            if caller and not simulated:
                repeats = s.scalar(select(func.count()).select_from(Call).where(
                    Call.business_id == b.id, Call.caller_number == caller, Call.simulated.is_(False),
                    Call.started_at > utcnow() - timedelta(hours=24),
                    Call.outcome.in_(("info", "dropped"))))
            call = s.scalar(select(Call).where(Call.provider_call_id == provider_call_id))
            if not call:
                call = Call(business_id=b.id, provider_call_id=provider_call_id, caller_number=caller,
                            language=b.language_default, simulated=simulated,
                            flagged=bool(flag_at) and repeats >= flag_at)
                s.add(call)
                s.flush()
                s.refresh(call)
        return call, repeats

    def call(self, call_id: str) -> Call | None:
        with self.db.session() as s:
            return s.get(Call, call_id)

    def call_by_provider_id(self, provider_call_id: str) -> Call | None:
        with self.db.session() as s:
            return s.scalar(select(Call).where(Call.provider_call_id == provider_call_id))

    def update_call(self, call_id: str, **values) -> None:
        with self.db.session() as s:
            call = s.get(Call, call_id)
            for k, v in values.items():
                setattr(call, k, v)

    def calls(self, business_id: str = "", outcome: str = "", limit: int = 50, offset: int = 0) -> list[Call]:
        q = select(Call).order_by(Call.started_at.desc()).limit(limit).offset(offset)
        if business_id:
            q = q.where(Call.business_id == business_id)
        if outcome:
            q = q.where(Call.outcome == outcome)
        with self.db.session() as s:
            return list(s.scalars(q))

    def cost_since(self, since: datetime) -> tuple[int, float]:
        with self.db.session() as s:
            n, usd = s.execute(select(func.count(), func.sum(Call.cost_usd)).where(
                Call.started_at >= since, Call.simulated.is_(False))).one()
        return n, usd or 0.0

    def close_abandoned(self, older_than: timedelta) -> int:
        """Calls that never finished properly (hang-up before audio, or a server crash)."""
        with self.db.session() as s:
            stale = s.scalars(select(Call).where(Call.ended_at.is_(None),
                                                 Call.started_at < utcnow() - older_than)).all()
            for c in stale:
                c.ended_at = utcnow()
                c.outcome = "booked" if c.bookings else c.outcome or "dropped"
                c.summary = c.summary or "The call ended unexpectedly before it could be summarized."
        return len(stale)

    # ---- Bookings, messages ----
    def check_availability(self, b: Business, k: Booking) -> None:
        check_booking(b, k, datetime.now(ZoneInfo(b.timezone)).replace(tzinfo=None))
        with self.db.session() as s:
            _check_capacity(s, b, k)

    def save_booking(self, b: Business, k: Booking) -> Booking:
        """Re-check capacity and save in one transaction. The row lock (PostgreSQL) stops two
        simultaneous calls from taking the last table or room."""
        with self.db.session() as s:
            s.scalar(select(Business).where(Business.id == b.id).with_for_update())
            _check_capacity(s, b, k)
            s.add(k)
        return k

    def update_booking(self, booking_id: str, **values) -> None:
        with self.db.session() as s:
            k = s.get(Booking, booking_id)
            for key, v in values.items():
                setattr(k, key, v)

    def bookings(self, business_id: str = "", upcoming_from: date | None = None) -> list[Booking]:
        q = select(Booking).order_by(Booking.date, Booking.time).limit(500)
        if business_id:
            q = q.where(Booking.business_id == business_id)
        if upcoming_from:
            q = q.where(Booking.date >= upcoming_from)
        with self.db.session() as s:
            return list(s.scalars(q))

    def save_message(self, m: Message) -> None:
        with self.db.session() as s:
            s.add(m)

    def follow_ups(self, business_id: str, done_since: datetime) -> list[Message]:
        """Every open message, plus those finished since `done_since`. Most urgent first, then newest."""
        q = (select(Message)
             .where(Message.business_id == business_id,
                    or_(Message.done_at.is_(None), Message.done_at >= done_since))
             .options(joinedload(Message.call)).order_by(Message.created_at.desc()))
        with self.db.session() as s:
            rows = list(s.scalars(q))
        return sorted(rows, key=lambda m: {"urgent": 0, "group": 1}.get(m.kind, 2))

    def message_business(self, message_id: str) -> str | None:
        with self.db.session() as s:
            return s.scalar(select(Message.business_id).where(Message.id == message_id))

    def set_message_done(self, message_id: str, done: bool) -> bool:
        with self.db.session() as s:
            m = s.get(Message, message_id)
            if m and done != bool(m.done_at):  # a second click keeps the first time
                m.done_at = utcnow() if done else None
        return m is not None

    # ---- Callers ----
    def caller(self, business_id: str, phone: str) -> Caller | None:
        if not phone:
            return None
        with self.db.session() as s:
            return s.scalar(select(Caller).where(Caller.business_id == business_id,
                                                 Caller.phone_number == phone))

    def remember_caller(self, business_id: str, phone: str, name: str = "", notes: str = "") -> None:
        if not phone:
            return
        with self.db.session() as s:
            c = s.scalar(select(Caller).where(Caller.business_id == business_id, Caller.phone_number == phone))
            if not c:
                c = Caller(business_id=business_id, phone_number=phone)
                s.add(c)
            c.last_seen = utcnow()
            c.name = name or c.name or ""
            c.notes = notes or c.notes or ""
