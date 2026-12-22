"""The owner app's Settings screen: how a business looks there, and what a saved change turns into."""
from datetime import datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .business import DAY_NAMES, DAYS, BusinessConfig, knowledge_text, topics
from .config import Settings
from .db import Business
from .store import Store, normalize_phone

DISCLOSURE = BusinessConfig.model_fields["ai_disclosure"].default
RECORDING_NOTICE = {"en": "This call may be recorded.", "es": "Esta llamada puede ser grabada."}
POLLY_VOICES = {"Joanna": "Friendly and clear", "Salli": "Bright", "Matthew": "Calm and warm", "Joey": "Relaxed"}


class _Part(BaseModel):
    model_config = ConfigDict(extra="ignore")


Text = Annotated[str, Field(max_length=300)]


class Profile(_Part):
    name: Annotated[str, Field(min_length=1, max_length=200)]
    address: Text
    timezone: Annotated[str, Field(max_length=64)]
    phone: Annotated[str, Field(max_length=40)]


class Period(_Part):
    open: Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
    close: Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


class Day(Period):
    closed: bool
    more: Annotated[list[Period], Field(max_length=3)] = []


class Topic(_Part):
    title: Annotated[str, Field(min_length=1, max_length=120)]
    detail: Annotated[str, Field(min_length=1, max_length=5000)]


class Voice(_Part):
    voiceId: Annotated[str, Field(max_length=100)]
    defaultLanguage: Literal["en", "es"]
    spanish: bool


class Handling(_Part):
    mode: Literal["staff-first", "always-ai"]
    ringDelay: Annotated[int, Field(ge=5, le=60)]
    transferNumber: Annotated[str, Field(max_length=40)]
    notifyNumber: Annotated[str, Field(max_length=40)] = ""
    maxMinutes: Annotated[int, Field(ge=2, le=30)]


class Disclosure(_Part):
    recordCalls: bool
    recordingNotice: bool
    aiDisclosure: bool
    keepDays: Annotated[int, Field(ge=0, le=3650)] = 0


class OwnerSettings(_Part):
    """Every part is optional: a screen sends only what it changes, so two open tabs can't undo each other."""
    profile: Profile | None = None
    hours: Annotated[list[Day], Field(min_length=7, max_length=7)] | None = None
    knowledge: Annotated[list[Topic], Field(max_length=100)] | None = None
    voice: Voice | None = None
    handling: Handling | None = None
    disclosure: Disclosure | None = None
    spots: list[dict] | None = None
    offers: list[dict] | None = None
    menu: list[dict] | None = None


def _default_voice(cfg: Settings) -> str:
    return cfg.polly_voice_en if cfg.tts_provider == "polly" else ""


def as_json(b: Business, cfg: Settings) -> dict:
    hours = []
    for key, name in zip(DAYS, DAY_NAMES):
        periods = [dict(zip(("open", "close"), r.replace("24:00", "00:00").split("-"))) for r in b.hours.get(key, [])]
        first = periods[0] if periods else {"open": "09:00", "close": "17:00"}
        hours.append({"day": name, "closed": not periods, **first, "more": periods[1:]})
    return {
        "businessId": b.id,
        "profile": {"name": b.name, "type": b.type, "address": b.address, "timezone": b.timezone, "phone": b.phone_number},
        "hours": hours,
        "knowledge": [{"id": f"t{i}", **t} for i, t in enumerate(topics(b.knowledge))],
        "voice": {"voiceId": b.voice_id or _default_voice(cfg), "defaultLanguage": b.language_default, "spanish": b.spanish},
        # Only voices that need no extra account. Empty when the operator picks the voice.
        "voices": [{"id": v, "name": v, "note": f"{note}. English."} for v, note in POLLY_VOICES.items()]
        if cfg.tts_provider == "polly" else [],
        "handling": {"mode": "always-ai" if b.forwarding_mode == "always_ai" else "staff-first",
                     "ringDelay": b.ring_delay_seconds, "ringsAtCarrier": b.staff_ring_by == "carrier",
                     "transferNumber": b.forward_to_human_number, "notifyNumber": b.notify_number,
                     "maxMinutes": b.max_minutes or max(2, round(cfg.max_call_seconds / 60))},
        "disclosure": {"recordCalls": b.record_calls, "recordingNotice": bool(b.recording_notice),
                       "aiDisclosure": bool(b.ai_disclosure), "keepDays": b.keep_days},
        "spots": b.spots, "offers": b.offers, "menu": b.menu}


class Problem(Exception):
    """Message is shown to the owner."""


def _phone(raw: str, what: str, required: bool = False) -> str:
    number = normalize_phone(raw)
    if not number and (raw.strip() or required):
        raise Problem(f"Check the {what}. It needs 10 digits, starting with the area code.")
    return number


def _columns(new: OwnerSettings, b: Business, cfg: Settings) -> dict:
    out = {}
    if p := new.profile:
        out |= {"name": p.name.strip(), "address": p.address.strip(), "timezone": p.timezone,
                "phone_number": _phone(p.phone, "business phone number", True)}
    if new.hours:
        out["hours"] = {}
        for key, name, d in zip(DAYS, DAY_NAMES, new.hours):
            periods = [] if d.closed else [d, *d.more]
            if any(x.open == x.close != "00:00" for x in periods):
                raise Problem(f"On {name}, the opening and closing times are the same.")
            out["hours"][key] = [f"{x.open}-{'24:00' if x.close == '00:00' else x.close}" for x in periods]
    if new.knowledge is not None:
        out["knowledge"] = knowledge_text([t.model_dump() for t in new.knowledge])
        if len(out["knowledge"]) < 20:
            raise Problem("Add at least one topic, so the assistant has something to tell callers.")
    if v := new.voice:
        if v.voiceId in POLLY_VOICES and cfg.tts_provider == "polly":
            out["voice_id"] = "" if v.voiceId == _default_voice(cfg) else v.voiceId
        out |= {"language_default": v.defaultLanguage, "spanish": v.spanish or v.defaultLanguage == "es"}
    if h := new.handling:
        out |= {"forwarding_mode": h.mode.replace("-", "_"), "ring_delay_seconds": h.ringDelay, "max_minutes": h.maxMinutes,
                "forward_to_human_number": _phone(h.transferNumber, "number to transfer callers to"),
                "notify_number": _phone(h.notifyNumber, "number to text")}
    if d := new.disclosure:
        # An owner's switch must not replace wording the operator wrote.
        out |= {"record_calls": d.recordCalls, "keep_days": d.keepDays,
                "ai_disclosure": (b.ai_disclosure or DISCLOSURE) if d.aiDisclosure else {},
                "recording_notice": (b.recording_notice or RECORDING_NOTICE) if d.recordCalls and d.recordingNotice else {}}
    for key in ("spots", "offers", "menu"):
        if (value := getattr(new, key)) is not None:
            out[key] = value
    return out


def save(store: Store, b: Business, new: OwnerSettings, cfg: Settings) -> Business:
    columns = _columns(new, b, cfg)
    whole = {f: getattr(b, f) for f in BusinessConfig.model_fields} | columns
    try:
        checked = BusinessConfig(**whole).model_dump()
    except ValidationError as e:
        first = e.errors()[0]
        text = first["msg"].removeprefix("Value error, ")
        if "loop back" in text:
            text = "The number to transfer callers to must be a different line from your business number, or calls go in circles."
        elif "staff_ring_by" in text:
            text = "Enter the number staff answer, so it can ring first."
        else:
            where = " ".join(str(x) if isinstance(x, str) else str(x + 1) for x in first["loc"])
            text = f"{where.replace('_', ' ').capitalize()}: {text}".lstrip(": ")
        raise Problem(text) from None
    today = datetime.now(ZoneInfo(checked["timezone"])).date()
    return store.save_settings(b.id, {k: checked[k] for k in columns}, today)
