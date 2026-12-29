"""All database reads and writes. Synchronous; async code calls it through asyncio.to_thread."""
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import joinedload

from .business import is_open_at
from .db import Booking, Business, Call, Caller, Database, Gap, Message, Order, utcnow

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
            raise BookingError("That time has already passed today. If they said tomorrow, the date is "
                               f"{now.date() + timedelta(days=1)}. For a motel, leave the time out unless they gave one.")
        margin = rules.get("last_seating_minutes_before_close", 0) if b.type == "restaurant" else 0
        if not is_open_at(b, when, margin):
            raise BookingError(
                "Closed at that time, or too close to closing. Check HOURS and suggest another time."
                if b.type == "restaurant" else
                "The front desk is closed at that arrival time. Offer another time or staff.")


def _mins(t: str) -> int:
    return int(t[:2]) * 60 + int(t[3:])


def _words(room: str) -> set[str]:
    return set(re.findall(r"\w+", room.lower().replace("rooms", "").replace("room", "")))


def _at_the_same_time(s, b: Business, k: Booking) -> list[Booking]:
    """Other bookings that would need a table or room while this one does."""
    active = select(Booking).where(Booking.business_id == b.id, Booking.status == "confirmed")
    if k.id:
        active = active.where(Booking.id != k.id)
    if b.type == "restaurant":
        window = b.booking.get("seating_minutes", 90)
        return [x for x in s.scalars(active.where(Booking.date == k.date)) if abs(_mins(x.time) - _mins(k.time)) < window]
    leaves = k.date + timedelta(days=k.party_size_or_nights)
    return [x for x in s.scalars(active.where(Booking.date < leaves, Booking.date > k.date - timedelta(days=400)))
            if x.date + timedelta(days=x.party_size_or_nights) > k.date]


def _give_spot(s, b: Business, k: Booking) -> None:
    """Pick the smallest table or room that fits and is free. Something too big for any one table is left
    without one, for staff to arrange."""
    need = k.party_size_or_nights if b.type == "restaurant" else k.guests or 1
    fits = [x for x in b.spots if x["seats"] >= need]
    if b.type == "motel" and k.room_type:
        fits = [x for x in fits if _words(x["kind"]) == _words(k.room_type)] or fits
    taken = {x.spot for x in _at_the_same_time(s, b, k)}
    free = sorted((x for x in fits if x["name"] not in taken), key=lambda x: x["seats"])
    if fits and not free:
        raise BookingError("No table is free around that time. Suggest another time or offer staff." if b.type == "restaurant"
                           else "No room of that kind is free for those nights. Suggest another room type or other dates, "
                                "or offer staff.")
    k.spot = free[0]["name"] if free else ""


def _check_space(s, b: Business, k: Booking) -> None:
    if b.spots:
        _give_spot(s, b, k)
    else:
        _check_capacity(s, b, k)


def _check_capacity(s, b: Business, k: Booking) -> None:
    capacity = b.booking.get("capacity")
    if not capacity:
        return
    active = select(Booking).where(Booking.business_id == b.id, Booking.status == "confirmed")
    if b.type == "restaurant":
        window = b.booking.get("seating_minutes", 90)
        taken = sum(x.party_size_or_nights for x in s.scalars(active.where(Booking.date == k.date))
                    if abs(_mins(x.time) - _mins(k.time)) < window)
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
            _check_space(s, b, k)

    def save_booking(self, b: Business, k: Booking) -> Booking:
        """Re-check capacity and save in one transaction. The row lock (PostgreSQL) stops two
        simultaneous calls from taking the last table or room."""
        with self.db.session() as s:
            s.scalar(select(Business).where(Business.id == b.id).with_for_update())
            _check_space(s, b, k)
            s.add(k)
        return k

    # ---- Changes made by the owner ----
    def add_booking(self, b: Business, k: Booking, spot: str) -> Booking:
        """Staff may book outside the assistant's rules, but not two parties at one table."""
        with self.db.session() as s:
            s.scalar(select(Business).where(Business.id == b.id).with_for_update())
            if spot:
                self._need_free(s, b, k, spot)
                k.spot = spot
            elif b.spots:
                _give_spot(s, b, k)
            s.add(k)
        return k

    def move_booking(self, business: Business, booking_id: str, spot: str) -> None:
        with self.db.session() as s:
            s.scalar(select(Business).where(Business.id == business.id).with_for_update())
            k = s.get(Booking, booking_id)
            if spot:
                self._need_free(s, business, k, spot)
            k.spot = spot

    @staticmethod
    def _need_free(s, b: Business, k: Booking, spot: str) -> None:
        if spot not in {x["name"] for x in b.spots}:
            raise BookingError("That one doesn't exist any more.")
        if any(x.spot == spot for x in _at_the_same_time(s, b, k)):
            raise BookingError("That one is already taken then.")

    def booking(self, booking_id: str) -> Booking | None:
        with self.db.session() as s:
            return s.get(Booking, booking_id)

    def save_settings(self, business_id: str, values: dict, today: date) -> Business:
        """New settings from the owner app. Upcoming bookings without a table get one if they can."""
        with self.db.session() as s:
            b = s.scalar(select(Business).where(Business.id == business_id).with_for_update())
            for key, v in values.items():
                setattr(b, key, v)
            b.edited_at = utcnow()
            s.flush()
            if "spots" in values:
                names = {x["name"] for x in b.spots}
                for k in s.scalars(select(Booking).where(
                        Booking.business_id == b.id, Booking.status == "confirmed",
                        Booking.date >= today - timedelta(days=30)).order_by(Booking.date, Booking.time)).all():
                    if k.spot not in names:
                        try:
                            _give_spot(s, b, k)
                        except BookingError:
                            k.spot = ""
                        s.flush()
        return b

    def update_booking(self, booking_id: str, **values) -> None:
        with self.db.session() as s:
            k = s.get(Booking, booking_id)
            for key, v in values.items():
                setattr(k, key, v)

    def bookings(self, business_id: str = "", upcoming_from: date | None = None) -> list[Booking]:
        q = select(Booking).options(joinedload(Booking.call)).order_by(Booking.date, Booking.time).limit(500)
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

    def guests(self, business_id: str) -> list[tuple[Caller, int, str]]:
        """Everyone with a name or who called, with their bookings and the language of their last call."""
        with self.db.session() as s:
            visits = dict(s.execute(select(Booking.phone, func.count()).where(
                Booking.business_id == business_id, Booking.status == "confirmed").group_by(Booking.phone)).all())
            spoke = dict(s.execute(select(Call.caller_number, Call.language).where(
                Call.business_id == business_id, Call.simulated.is_(False)).order_by(Call.started_at)).all())
            return [(c, visits.get(c.phone_number, 0), spoke.get(c.phone_number, "en")) for c in s.scalars(
                select(Caller).where(Caller.business_id == business_id).order_by(Caller.last_seen.desc()).limit(1000))]

    def caller_by_id(self, caller_id: str) -> Caller | None:
        with self.db.session() as s:
            return s.get(Caller, caller_id)

    def update_caller(self, caller_id: str, **values) -> None:
        with self.db.session() as s:
            c = s.get(Caller, caller_id)
            for k, v in values.items():
                setattr(c, k, v)

    # ---- Deleting people's data ----
    def delete_call(self, call_id: str) -> None:
        """The call and any message left on it. Bookings and orders stay, because staff still need them."""
        with self.db.session() as s:
            for t in (Booking, Order):
                s.execute(update(t).where(t.call_id == call_id).values(call_id=None))
            s.execute(delete(Message).where(Message.call_id == call_id))
            s.execute(delete(Call).where(Call.id == call_id))

    def forget_caller(self, caller_id: str, today: date) -> list[str]:
        """Remove a guest and their past bookings. Returns their calls, for the caller to delete with the recordings."""
        with self.db.session() as s:
            c = s.get(Caller, caller_id)
            mine = lambda t, col: (t.business_id == c.business_id, col == c.phone_number)  # noqa: E731
            calls = list(s.scalars(select(Call.id).where(*mine(Call, Call.caller_number))))
            s.execute(delete(Booking).where(*mine(Booking, Booking.phone),
                                            or_(Booking.status != "confirmed", Booking.date < today)))
            s.execute(delete(Order).where(*mine(Order, Order.phone), Order.date < today))
            s.delete(c)
        return calls

    def expired_calls(self) -> list[Call]:
        """Calls whose recording and transcript are older than their business wants to keep."""
        with self.db.session() as s:
            out = []
            for b in s.scalars(select(Business).where(Business.keep_days > 0)):
                out += s.scalars(select(Call).where(
                    Call.business_id == b.id, Call.ended_at < utcnow() - timedelta(days=b.keep_days),
                    Call.wiped.is_(False)).limit(200)).all()
            return out

    # ---- Questions without an answer ----
    def note_gap(self, business_id: str, question: str, language: str) -> None:
        question = " ".join(question.split())[:200]
        plain = lambda q: re.sub(r"\W+", " ", q.casefold()).strip()  # noqa: E731
        with self.db.session() as s:
            for g in s.scalars(select(Gap).where(Gap.business_id == business_id, Gap.closed_at.is_(None))):
                if plain(g.question) == plain(question):
                    g.asked, g.last_asked = g.asked + 1, utcnow()
                    return
            s.add(Gap(business_id=business_id, question=question, language=language))

    def gaps(self, business_id: str) -> list[Gap]:
        with self.db.session() as s:
            return list(s.scalars(select(Gap).where(Gap.business_id == business_id, Gap.closed_at.is_(None))
                                  .order_by(Gap.asked.desc(), Gap.last_asked.desc()).limit(50)))

    def close_gap(self, business_id: str, gap_id: str) -> bool:
        with self.db.session() as s:
            g = s.get(Gap, gap_id)
            if not g or g.business_id != business_id:
                return False
            g.closed_at = utcnow()
            return True

    # ---- Pickup orders ----
    def save_order(self, o: Order) -> Order:
        with self.db.session() as s:
            s.scalar(select(Business).where(Business.id == o.business_id).with_for_update())  # one number each
            o.number = (s.scalar(select(func.max(Order.number)).where(Order.business_id == o.business_id)) or 100) + 1
            s.add(o)
        return o

    def orders(self, business_id: str, since: date) -> list[Order]:
        with self.db.session() as s:
            return list(s.scalars(select(Order).options(joinedload(Order.call)).where(
                Order.business_id == business_id, Order.date >= since,
                Order.stage.not_in(("collected", "cancelled"))).order_by(Order.date, Order.time)))

    def set_order_stage(self, business_id: str, order_id: str, stage: str) -> bool:
        with self.db.session() as s:
            o = s.get(Order, order_id)
            if not o or o.business_id != business_id:
                return False
            o.stage = stage
            return True

    # ---- Numbers for the owner ----
    def finished_calls(self, business_id: str, since: datetime | None = None, limit: int = 500) -> list[Call]:
        q = select(Call).where(Call.business_id == business_id, Call.ended_at.is_not(None))
        if since:
            q = q.where(Call.started_at >= since, Call.simulated.is_(False))
        with self.db.session() as s:
            return list(s.scalars(q.order_by(Call.started_at.desc()).limit(limit)))

    def tests_today(self, business_id: str) -> int:
        with self.db.session() as s:
            return s.scalar(select(func.count()).select_from(Call).where(
                Call.business_id == business_id, Call.simulated.is_(True),
                Call.started_at > utcnow() - timedelta(hours=24)))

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
