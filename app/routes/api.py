"""JSON for the owner app in web/. Everything here is limited to the signed-in person's own businesses.

The owner app reaches these through its own address (see rewrites in web/next.config.ts), so there is
no cross-site access to allow, and the SameSite cookie keeps other sites from posting here.
"""
import datetime as dt
from collections import Counter
from datetime import timedelta
from typing import Annotated, Literal
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request, WebSocket
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .. import owner_settings
from ..accounts import MIN_PASSWORD
from ..db import Booking, Business, Call, Caller, Message, Order, User, utcnow
from ..store import BookingError, normalize_phone
from .dashboard import db, recording_response, talk

router = APIRouter(prefix="/api")
DONE_DAYS = 30
TESTS_PER_DAY = 50  # each one uses the paid model, when one is set up
LINE_ROLES = {"agent": "ai", "caller": "caller", "staff": "note"}
TOO_MANY = "Too many tries. Wait 15 minutes and try again."


async def session_user(c: Request | WebSocket) -> User | None:
    uid, version = c.session.get("owner") or ("", 0)
    user = await db(c.app.state.accounts.get, uid) if uid else None
    return user if user and user.session_version == version else None  # removed, or the password was changed since


async def signed_in(request: Request) -> User:
    if not (user := await session_user(request)):
        raise HTTPException(401, "Sign in first.")
    return user


Owner = Annotated[User, Depends(signed_in)]


def start_session(request: Request, user: User) -> None:
    request.session["owner"] = [user.id, user.session_version]


class Login(BaseModel):
    email: Annotated[str, Field(max_length=254)]
    password: Annotated[str, Field(max_length=200)]


@router.post("/login")
async def login(request: Request, body: Login):
    guard, who = request.app.state.guard, request.client.host if request.client else ""
    email = body.email.strip().lower()
    pair = f"{who} {email}"
    limits = {pair: 5, f"from {who}": 30, f"for {email}": 50}
    if guard.blocked(limits):
        return JSONResponse({"error": TOO_MANY}, 429)
    guard.missed(limits)  # counted before the slow check, so parallel guesses can't slip past
    user = await db(request.app.state.accounts.sign_in, email, body.password)
    if not user:
        return JSONResponse({"error": "That email and password don't match."}, 401)
    guard.passed(pair)
    start_session(request, user)
    return {"error": ""}


@router.post("/logout")
async def logout(request: Request):
    request.session.pop("owner", None)
    return {"error": ""}


class Link(BaseModel):
    token: Annotated[str, Field(max_length=100)]


class NewPassword(Link):
    password: Annotated[str, Field(max_length=200)]


OLD_LINK = "This link has expired or was already used. Ask for a new one."


@router.post("/link")
async def link(request: Request, body: Link):
    email = await db(request.app.state.accounts.link_email, body.token)
    return JSONResponse({"error": "" if email else OLD_LINK, "email": email or ""}, 200 if email else 410)


@router.post("/password")
async def password(request: Request, body: NewPassword):
    if len(body.password) < MIN_PASSWORD or len(set(body.password)) < 5:
        return JSONResponse({"error": f"Use at least {MIN_PASSWORD} characters, and not just a few repeated ones."}, 422)
    if not await db(request.app.state.accounts.link_email, body.token):  # before hashing, which is slow
        return JSONResponse({"error": OLD_LINK}, 410)
    user = await db(request.app.state.accounts.set_password, body.token, body.password)
    if not user:
        return JSONResponse({"error": OLD_LINK}, 410)
    start_session(request, user)
    return {"error": ""}


def business_json(b: Business) -> dict:
    return {"id": b.id, "name": b.name, "type": b.type, "city": b.city, "timezone": b.timezone, "phone": b.phone_number}


@router.get("/me")
async def me(request: Request, user: Owner):
    talks = request.app.state.service.settings.stt_provider == "whisper"
    return {"email": user.email, "name": user.name,
            "businesses": [{**business_json(b), "talk": talks} for b in sorted(user.businesses, key=lambda b: b.name)]}


def check_access(user: User, business_id: str | None) -> None:
    """404, not 403: whether another business's record exists is nobody else's concern."""
    if business_id not in {b.id for b in user.businesses}:
        raise HTTPException(404)


def follow_up(m: Message) -> dict:
    return {"id": m.id, "kind": m.kind, "subject": m.subject, "detail": m.body, "who": m.name,
            "phone": normalize_phone(m.callback_number), "phoneAsGiven": m.callback_number,
            "at": m.created_at.isoformat(), "callId": m.call_id, "facts": m.facts,
            "done": m.done_at is not None, "test": m.call.simulated}


def lines_json(transcript: list[dict]) -> list[dict]:
    return [{"role": LINE_ROLES[x["role"]], "text": x["text"], "at": x["t"]} for x in transcript if x["role"] in LINE_ROLES]


def call_json(c: Call) -> dict:
    return {"id": c.id, "startedAt": c.started_at.isoformat(), "caller": c.caller_number, "language": c.language,
            "outcome": c.outcome or "info", "durationSec": round(c.ai_seconds), "summary": c.summary,
            "hasRecording": bool(c.recording_url), "test": c.simulated, "wiped": c.wiped,
            "leftMessage": bool(c.messages),
            "rescued": c.business.forwarding_mode == "staff_first" and not c.simulated
            and c.ai_seconds > 0 and c.outcome != "dropped",
            "transcript": lines_json(c.transcript)}


@router.get("/follow-ups")
async def follow_ups(request: Request, user: Owner, business: str):
    check_access(user, business)
    rows = await db(request.app.state.service.store.follow_ups, business, utcnow() - timedelta(days=DONE_DAYS))
    return [follow_up(m) for m in rows]


class Done(BaseModel):
    done: bool


@router.post("/follow-ups/{message_id}")
async def set_done(request: Request, user: Owner, message_id: str, body: Done):
    store = request.app.state.service.store
    check_access(user, await db(store.message_business, message_id))
    await db(store.set_message_done, message_id, body.done)
    return {"id": message_id, "done": body.done}


async def own_call(request: Request, user: Owner, call_id: str) -> Call:
    c = await db(request.app.state.service.store.call, call_id)
    check_access(user, c.business_id if c else None)
    return c


OwnCall = Annotated[Call, Depends(own_call)]


@router.get("/calls/{call_id}")
async def call(c: OwnCall):
    return call_json(c)


@router.get("/calls/{call_id}/recording")
async def recording(request: Request, c: OwnCall):
    return await recording_response(request, c)


@router.post("/calls/{call_id}/delete")
async def delete_call(request: Request, c: OwnCall):
    if not c.ended_at:
        return problem("Wait until the call has ended.", 409)
    await db(request.app.state.service.delete_call, c.id)
    return {"error": ""}


def problem(text: str, status: int = 422) -> JSONResponse:
    return JSONResponse({"error": text}, status)


async def own_business(request: Request, user: Owner, business: str) -> Business:
    """The business named in the address, read afresh."""
    check_access(user, business)
    return await db(request.app.state.service.store.business, business)


OwnBusiness = Annotated[Business, Depends(own_business)]


def local_today(b: Business) -> dt.date:
    return dt.datetime.now(ZoneInfo(b.timezone)).date()


@router.get("/calls")
async def calls(request: Request, b: OwnBusiness):
    return [call_json(c) for c in await db(request.app.state.service.store.finished_calls, b.id)]


# ---- Calls in progress ----

@router.get("/live")
async def live(request: Request, b: OwnBusiness):
    """What is being said right now, straight from the running calls."""
    return [{"id": s.call.id, "caller": s.call.caller_number, "language": s.lang, "startedAt": s.call.started_at.isoformat(),
             "test": s.call.simulated, "transcript": lines_json(s.transcript),
             "held": booking_json(b, s.tools.held) if s.tools.held else None,
             "booked": [booking_json(b, k) for k in s.tools.booked]}
            for s in list(request.app.state.service.sessions.values()) if s.b.id == b.id]


class Words(BaseModel):
    text: Annotated[str, Field(min_length=1, max_length=500)]


@router.post("/calls/{call_id}/assist")
async def assist(request: Request, c: OwnCall, body: Words):
    if not (session := request.app.state.service.sessions.get(c.id)):
        return problem("That call has ended.", 409)
    session.assist(body.text)
    return {"error": ""}


@router.post("/calls/{call_id}/take-over")
async def take_over(request: Request, c: OwnCall):
    if not (session := request.app.state.service.sessions.get(c.id)):
        return problem("That call has ended.", 409)
    if not session.take_over():
        return problem("Add a number to transfer callers to in Settings first.", 409)
    return {"error": ""}


# ---- Test calls, typed or spoken ----

async def too_many_tests(svc, b: Business) -> str:
    if await db(svc.store.tests_today, b.id) >= TESTS_PER_DAY:
        return f"That's {TESTS_PER_DAY} test calls in a day, which is the limit. Try again tomorrow."
    if sum(s.call.simulated and s.b.id == b.id for s in svc.sessions.values()) >= 5:
        return "Too many test calls are open. Hang up one of them first."
    return ""


@router.post("/test-calls")
async def start_test(request: Request, b: OwnBusiness):
    svc = request.app.state.service
    if why := await too_many_tests(svc, b):
        return problem(why, 429)
    return {"id": (await svc.start_test(b)).id}


@router.websocket("/test-calls/talk")
async def talk_to_it(ws: WebSocket, business: str):
    """A test call by microphone. Only with free local speech, so trying it can never cost money."""
    svc = ws.app.state.service
    # Cookies travel with cross-site WebSockets, so check that the owner app opened this one.
    from_app = urlparse(ws.headers.get("origin", "")).netloc == urlparse(svc.settings.owner_app_url).netloc
    user = await session_user(ws)
    b = next((x for x in user.businesses if x.id == business), None) if user and from_app else None
    if not b or svc.settings.stt_provider != "whisper":
        return await ws.close(1008)
    await ws.accept()
    if why := await too_many_tests(svc, b):
        await ws.send_json({"end": "", "error": why})
        return await ws.close()
    await talk(ws, b, voice=1, announce=True)


@router.get("/test-calls/{call_id}")
async def test_call(request: Request, c: OwnCall):
    session = request.app.state.service.sessions.get(c.id)
    return {"over": bool(c.ended_at), "failed": bool(c.error), "lines": lines_json(session.transcript if session else c.transcript),
            "practice": request.app.state.service.settings.llm_provider == "practice",
            "booked": bool(c.bookings)}


@router.post("/test-calls/{call_id}/say")
async def say_in_test(request: Request, c: OwnCall, body: Words):
    if not request.app.state.service.say_in_test(c.id, body.text):
        return problem("That test call has ended. Start a new one.", 409)
    return {"error": ""}


@router.post("/test-calls/{call_id}/end")
async def end_test(request: Request, c: OwnCall):
    request.app.state.service.end_test(c.id)
    return {"error": ""}


# ---- Bookings ----

def booking_json(b: Business, k: Booking) -> dict:
    return {"id": k.id or "", "callId": k.call_id, "guest": k.guest_name, "phone": k.phone, "size": k.party_size_or_nights,
            "guests": k.guests, "date": k.date.isoformat(), "time": k.time, "minutes": b.booking.get("seating_minutes", 90),
            "roomType": k.room_type, "request": k.special_requests, "spot": k.spot}


@router.get("/bookings")
async def bookings(request: Request, b: OwnBusiness):
    # Back far enough to include a long motel stay that is still going on.
    rows = await db(request.app.state.service.store.bookings, b.id, local_today(b) - timedelta(days=30))
    return [booking_json(b, k) | {"test": bool(k.call and k.call.simulated)} for k in rows if k.status == "confirmed"]


class NewBooking(BaseModel):
    guest: Annotated[str, Field(min_length=1, max_length=100)]
    phone: Annotated[str, Field(max_length=40)] = ""
    date: dt.date
    time: Annotated[str, Field(pattern=r"^(([01]\d|2[0-3]):[0-5]\d)?$")] = ""
    size: Annotated[int, Field(ge=1, le=500)]
    guests: Annotated[int, Field(ge=1, le=500)] | None = None
    roomType: Annotated[str, Field(max_length=100)] = ""
    request: Annotated[str, Field(max_length=300)] = ""
    spot: Annotated[str, Field(max_length=40)] = ""


@router.post("/bookings")
async def add_booking(request: Request, b: OwnBusiness, body: NewBooking):
    phone, store = normalize_phone(body.phone), request.app.state.service.store
    if body.phone.strip() and not phone:
        return problem("Check the phone number. It needs 10 digits, starting with the area code.")
    if b.type == "restaurant" and not body.time:
        return problem("Choose a time.")
    if not local_today(b) <= body.date <= local_today(b) + timedelta(days=730):
        return problem("Choose a date from today on.")
    k = Booking(business_id=b.id, guest_name=body.guest.strip(), phone=phone, party_size_or_nights=body.size, date=body.date,
                time=body.time, guests=body.guests, room_type=body.roomType, special_requests=body.request.strip(),
                status="confirmed", sms_status="", spot="")
    try:
        k = await db(store.add_booking, b, k, body.spot)
    except BookingError as e:
        return problem(str(e) if body.spot else "Nothing that fits is free then.", 409)
    await db(store.remember_caller, b.id, phone, k.guest_name)
    return booking_json(b, k)


class BookingChange(BaseModel):
    spot: Annotated[str, Field(max_length=40)] | None = None
    cancel: bool = False


@router.post("/bookings/{booking_id}")
async def change_booking(request: Request, user: Owner, booking_id: str, body: BookingChange):
    store = request.app.state.service.store
    k = await db(store.booking, booking_id)
    check_access(user, k.business_id if k else None)
    try:
        if body.cancel:
            await db(store.update_booking, k.id, status="cancelled")
        elif body.spot is not None:
            await db(store.move_booking, k.business, k.id, body.spot)
    except BookingError as e:
        return problem(str(e), 409)
    return {"error": ""}


# ---- Settings ----

@router.get("/settings")
async def settings(request: Request, b: OwnBusiness):
    return owner_settings.as_json(b, request.app.state.service.settings)


@router.post("/settings")
async def save_settings(request: Request, b: OwnBusiness, body: owner_settings.OwnerSettings):
    svc = request.app.state.service
    try:
        return owner_settings.as_json(await db(owner_settings.save, svc.store, b, body, svc.settings), svc.settings)
    except owner_settings.Problem as e:
        return problem(str(e))


# ---- Guests ----

@router.get("/guests")
async def guests(request: Request, b: OwnBusiness):
    return [{"id": c.id, "name": c.name, "phone": c.phone_number, "language": language, "visits": visits,
             "lastSeen": c.last_seen.isoformat(), "notes": c.owner_notes, "staffFirst": c.staff_first}
            for c, visits, language in await db(request.app.state.service.store.guests, b.id)]


class GuestChange(BaseModel):
    name: Annotated[str, Field(max_length=100)] | None = None
    notes: Annotated[str, Field(max_length=500)] | None = None
    staffFirst: bool | None = None


async def own_guest(request: Request, user: Owner, guest_id: str) -> Caller:
    c = await db(request.app.state.service.store.caller_by_id, guest_id)
    check_access(user, c.business_id if c else None)
    return c


OwnGuest = Annotated[Caller, Depends(own_guest)]


@router.post("/guests/{guest_id}")
async def change_guest(request: Request, c: OwnGuest, body: GuestChange):
    b = await db(request.app.state.service.store.business, c.business_id)
    if body.staffFirst and not b.forward_to_human_number:
        return problem("Add the number your staff answer in Settings, under Call handling, first.")
    new = {"name": body.name, "owner_notes": body.notes, "staff_first": body.staffFirst}
    await db(request.app.state.service.store.update_caller, c.id, **{k: v for k, v in new.items() if v is not None})
    return {"error": ""}


@router.post("/guests/{guest_id}/forget")
async def forget_guest(request: Request, c: OwnGuest):
    svc = request.app.state.service
    today = local_today(await db(svc.store.business, c.business_id))
    for call_id in await db(svc.store.forget_caller, c.id, today):
        await db(svc.delete_call, call_id)
    return {"error": ""}


# ---- Insights ----

@router.get("/insights")
async def insights(request: Request, b: OwnBusiness):
    store, zone, now = request.app.state.service.store, ZoneInfo(b.timezone), utcnow()
    month = await db(store.finished_calls, b.id, now - timedelta(days=28), 20_000)
    week = [c for c in month if c.started_at >= now - timedelta(days=7)]
    booked = [k for c in week for k in c.bookings if k.status == "confirmed"]
    busy = Counter((t.weekday(), t.hour) for t in (c.started_at.astimezone(zone) for c in month))
    first = min((h for _, h in busy), default=9)
    last = max((h for _, h in busy), default=17)
    return {"calls": len(week), "saved": sum(call_json(c)["rescued"] for c in week),
            "seconds": round(sum(c.ai_seconds for c in week)), "units": sum(k.party_size_or_nights for k in booked),
            "busy": {"firstHour": first, "rows": [[busy[d, h] for h in range(first, last + 1)] for d in range(7)]},
            "gaps": [{"id": g.id, "question": g.question, "asked": g.asked, "language": g.language}
                     for g in await db(store.gaps, b.id)]}


@router.post("/gaps/{gap_id}/close")
async def close_gap(request: Request, b: OwnBusiness, gap_id: str):
    if not await db(request.app.state.service.store.close_gap, b.id, gap_id):
        raise HTTPException(404)
    return {"error": ""}


# ---- Pickup orders ----

def order_json(o: Order) -> dict:
    return {"id": o.id, "number": o.number, "name": o.name, "phone": o.phone, "items": o.items, "date": o.date.isoformat(),
            "time": o.time, "stage": o.stage, "test": bool(o.call and o.call.simulated)}


@router.get("/orders")
async def orders(request: Request, b: OwnBusiness):
    return [order_json(o) for o in await db(request.app.state.service.store.orders, b.id, local_today(b) - timedelta(days=1))]


class Stage(BaseModel):
    stage: Literal["new", "preparing", "ready", "collected", "cancelled"]


@router.post("/orders/{order_id}")
async def move_order(request: Request, b: OwnBusiness, order_id: str, body: Stage):
    if not await db(request.app.state.service.store.set_order_stage, b.id, order_id, body.stage):
        raise HTTPException(404)
    return {"error": ""}
