"""Business profile: validation of the onboarding YAML, opening hours, prompt rendering."""
import re
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

import yaml
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from sqlalchemy import select

from .config import ROOT
from .db import Business, Database

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
E164 = re.compile(r"^\+[1-9]\d{7,14}$")
RANGE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-4]):[0-5]\d$")


def _short(limit: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=limit)]


class Spot(BaseModel):
    """A table or a room."""
    model_config = ConfigDict(extra="forbid")
    name: _short(20)
    seats: int = Field(ge=1, le=50)  # for a room, how many guests it sleeps
    kind: str = Field("", max_length=50)  # room type, as the assistant should say it


class Offer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(max_length=40)
    title: _short(80)
    when: _short(120)
    says: _short(300)
    price: float = Field(0, ge=0, le=10_000)
    on: bool = True


class MenuItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: _short(80)
    price: float = Field(ge=0, le=1_000)


class BookingRules(BaseModel):
    model_config = ConfigDict(extra="forbid")
    max_size: int = Field(8, ge=1)
    max_days_ahead: int = Field(90, ge=1)
    capacity: int | None = Field(None, ge=1)
    seating_minutes: int = Field(90, ge=15)
    last_seating_minutes_before_close: int = Field(0, ge=0)


class BusinessConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")
    slug: str = Field(pattern=r"^[a-z0-9-]+$")
    name: str
    type: Literal["restaurant", "motel"]
    city: str
    address: str = ""
    timezone: str
    phone_number: str
    agent_number: str
    forward_to_human_number: str = ""
    notify_number: str = ""
    forwarding_mode: Literal["always_ai", "staff_first"] = "staff_first"
    staff_ring_by: Literal["carrier", "app"] = "carrier"
    ring_delay_seconds: int = Field(20, ge=5, le=60)
    voice_id: str = ""
    voice_id_es: str = ""
    language_default: Literal["en", "es"] = "en"
    recording_notice: dict[Literal["en", "es"], str] = {}
    ai_disclosure: dict[Literal["en", "es"], str] = {
        "en": "I'm an automated assistant.", "es": "Soy un asistente automático."}
    hours: dict[str, list[str]]
    booking: BookingRules = BookingRules()
    knowledge: str = Field(min_length=20, max_length=30_000)
    spanish: bool = True
    record_calls: bool = True
    max_minutes: int = Field(0, ge=0, le=30)
    keep_days: int = Field(0, ge=0, le=3650)
    spots: list[Spot] = Field([], max_length=300)
    offers: list[Offer] = Field([], max_length=20)
    menu: list[MenuItem] = Field([], max_length=200)

    @field_validator("spots", "menu")
    @classmethod
    def _no_repeats(cls, v):
        names = [x.name.casefold() for x in v]
        if repeated := next((x.name for x in v if names.count(x.name.casefold()) > 1), None):
            raise ValueError(f"{repeated!r} is listed twice")
        return v

    @field_validator("recording_notice", "ai_disclosure", mode="before")
    @classmethod
    def _blank_is_off(cls, v):
        return v or {}

    @field_validator("timezone")
    @classmethod
    def _tz(cls, v):
        try:
            ZoneInfo(v)
        except (KeyError, OSError):  # a KeyError would escape pydantic as a traceback
            raise ValueError(f"unknown time zone {v!r}; use a name like America/Chicago") from None
        return v

    @field_validator("phone_number", "agent_number", "forward_to_human_number", "notify_number")
    @classmethod
    def _phone(cls, v, info):
        if not v and info.field_name in ("forward_to_human_number", "notify_number"):
            return v
        if not E164.match(v):
            raise ValueError("use E.164 format, e.g. +15205550100")
        return v

    @field_validator("hours", mode="before")
    @classmethod
    def _hours(cls, v):
        out = {}
        for day in DAYS:
            ranges = (v or {}).get(day)
            if ranges is None:
                raise ValueError(f"hours missing for {day}")
            ranges = [] if ranges == "closed" else ranges
            if not all(isinstance(r, str) and RANGE.match(r) for r in ranges):
                raise ValueError(f"{day}: use 'closed' or a list like ['11:00-22:00']")
            out[day] = ranges
        return out

    @model_validator(mode="after")
    def _no_loops(self):
        # Staff calls to a line that itself forwards to us would ring in circles.
        if self.forward_to_human_number in (self.phone_number, self.agent_number):
            raise ValueError("forward_to_human_number must be a different line from phone_number "
                             "and agent_number, or transferred calls loop back to the AI")
        if self.forwarding_mode == "staff_first" and self.staff_ring_by == "app" \
                and not self.forward_to_human_number:
            raise ValueError("staff_ring_by: app needs forward_to_human_number")
        return self


# Usually set in the owner app; a YAML file that doesn't mention them leaves them alone.
APP_FIELDS = {"spanish", "record_calls", "max_minutes", "keep_days", "spots", "offers", "menu"}


def load_business(db: Database, path: str | Path, replace: bool = True) -> Business:
    """Add or update a business. With replace off, one that was changed in the owner app is left as it is."""
    cfg = BusinessConfig(**yaml.safe_load(Path(path).read_text(encoding="utf-8")))
    with db.session() as s:
        b = s.scalar(select(Business).where(Business.slug == cfg.slug)) or Business(slug=cfg.slug)
        if b.edited_at and not replace:
            return b
        for key, value in cfg.model_dump().items():
            if not (b.id and key in APP_FIELDS and key not in cfg.model_fields_set):
                setattr(b, key, value)
        b.edited_at = None
        s.add(b)
    return b


# ---- Opening hours -------------------------------------------------------------------

def _minutes(hhmm: str) -> int:
    return int(hhmm[:2]) * 60 + int(hhmm[3:])


def open_windows(b: Business, day: date) -> list[tuple[datetime, datetime]]:
    """Opening periods that start on `day`, as naive local datetimes. Handles past-midnight."""
    midnight = datetime.combine(day, time())
    out = []
    for r in b.hours.get(DAYS[day.weekday()], []):
        start, end = (_minutes(x) for x in r.split("-"))
        if end <= start:
            end += 24 * 60
        out.append((midnight + timedelta(minutes=start), midnight + timedelta(minutes=end)))
    return out


def is_open_at(b: Business, when: datetime, margin_before_close: int = 0) -> bool:
    return any(start <= when <= end - timedelta(minutes=margin_before_close) and when < end
               for d in (when.date() - timedelta(days=1), when.date())
               for start, end in open_windows(b, d))


def spoken_time(t: str) -> str:
    h, m = int(t[:2]) % 24, int(t[3:])
    return f"{h % 12 or 12}{f':{m:02d}' if m else ''} {'AM' if h < 12 else 'PM'}"


def hours_text(b: Business) -> str:
    parts = []
    for key, name in zip(DAYS, DAY_NAMES):
        ranges = b.hours.get(key, [])
        text = " and ".join(" to ".join(spoken_time(x) for x in r.split("-")) for r in ranges)
        parts.append(f"{name} {text or 'closed'}")
    return "; ".join(parts)


# ---- Prompt --------------------------------------------------------------------------

def render_system_prompt(b: Business) -> str:
    """Part B plus the operational addendum. Identical for every call, so it caches."""
    cfg = ROOT / "config"
    text = (cfg / "runtime_prompt.txt").read_text(encoding="utf-8") + \
        (cfg / "runtime_prompt_addendum.txt").read_text(encoding="utf-8")
    knowledge = b.knowledge.strip()
    if b.address:
        knowledge = f"ADDRESS: {b.address}\n{knowledge}"
    lang = b.language_default
    values = {
        "business_name": b.name, "business_type": b.type, "city": b.city,
        "business_knowledge": knowledge, "hours": hours_text(b),
        "staff_number": b.forward_to_human_number or "none; take a message instead",
        "recording_notice_or_empty": b.recording_notice.get(lang, ""),
        "ai_disclosure_or_empty": b.ai_disclosure.get(lang, ""),
    }
    # Single pass, so braces inside a business's own text are never expanded.
    return re.sub(r"\{\{(\w+)\}\}", lambda m: values[m.group(1)], text) + _extras(b)


def money(n: float) -> str:
    return f"${n:.0f}" if n == int(n) else f"${n:.2f}"


def _extras(b: Business) -> str:
    """What the owner switched on in the app."""
    out = []
    if not b.spanish:
        out.append("LANGUAGE\nSpeak only English on this line. If the caller can't, offer to transfer to staff or take a message.")
    if offers := [o for o in b.offers if o["on"]]:
        out.append("OFFERS\nYou may suggest one of these, at most once per call, when its moment comes up naturally. "
                   "Take no for an answer. Stay close to the words given.\n" + "\n".join(
                       f'- {o["when"]}: "{o["says"]}"' + (f' It costs {money(o["price"])}.' if o["price"] else "")
                       for o in offers))
    if b.type == "restaurant" and b.menu:
        out.append("PICKUP MENU\nYou can take orders for pickup today from this menu only, whatever KNOWLEDGE says about "
                   "takeout. Get the items, any note such as an allergy, a pickup time and a name. Call propose_order, read "
                   "everything back with the total, and call confirm_order only after a yes. They pay at pickup: never take "
                   "a card number.\n" + "\n".join(f'- {x["name"]} {money(x["price"])}' for x in b.menu))
    return "".join(f"\n{x}\n" for x in out)


# ---- Knowledge as topics, which is how the owner app shows it ---------------------------

_HEADING = re.compile(r"# (.+)|([A-Z][A-Z0-9 ,&'/-]+(?:\(.*\))?):?")


def topics(knowledge: str) -> list[dict]:
    """Split on "# Title" lines, or on the ALL CAPS headings used in the YAML files."""
    out = []
    for line in filter(None, (x.strip() for x in knowledge.splitlines())):
        if m := _HEADING.fullmatch(line):
            out.append({"title": (m[1] or m[2].capitalize()).strip(), "detail": []})
            continue
        if not out:
            out.append({"title": "General", "detail": []})
        out[-1]["detail"].append(line.removeprefix("- "))
    return [{"title": t["title"], "detail": "\n".join(t["detail"])} for t in out]


def knowledge_text(items: list[dict]) -> str:
    out = []
    for t in items:
        out.append("# " + " ".join(t["title"].split()))
        out += [f"- {x.strip().removeprefix('- ')}" for x in t["detail"].splitlines() if x.strip()]
    return "\n".join(out)


def render_call_context(b: Business, now: datetime, caller_number: str, history: str,
                        prior_transcript: str = "", test: bool = False) -> str:
    """Per-call facts. Fixed at the start of the call and kept out of the cached prompt."""
    days = [now.date() + timedelta(days=i) for i in range(15)]
    calendar = ", ".join(f"{DAY_NAMES[d.weekday()][:3]} {d.isoformat()}" for d in days)
    unit = ("Booking size is the party size; a time is required." if b.type == "restaurant" else
            "Booking size is the number of nights; also ask how many guests and which room type.")
    lines = [
        "THIS CALL",
        f"Local time now: {DAY_NAMES[now.weekday()]} {now:%Y-%m-%d %H:%M}. "
        f"Tomorrow is {days[1].isoformat()}. Next days: {calendar}.",
        f"{unit} Bookings larger than {b.booking.get('max_size')} go to staff.",
        "Caller ID: " + ("available; use it for the text confirmation unless they give another number."
                         if caller_number else "none, because the owner is testing. Don't ask for a number for the text."
                         if test else "withheld; ask for a mobile number for the confirmation."),
        f"Caller history: {history or 'none; treat as a new caller.'}",
    ]
    if prior_transcript:
        lines.append("You already spoke with this caller and tried to transfer them, but staff did "
                     "not pick up. Offer to take a message. Conversation so far:\n" + prior_transcript)
    return "\n".join(lines)
