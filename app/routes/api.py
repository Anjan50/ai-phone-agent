"""JSON for the owner app in web/. Everything here is limited to the signed-in person's own businesses.

The owner app reaches these through its own address (see rewrites in web/next.config.ts), so there is
no cross-site access to allow, and the SameSite cookie keeps other sites from posting here.
"""
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from ..accounts import MIN_PASSWORD
from ..db import Business, Call, Message, User, utcnow
from ..store import normalize_phone
from .dashboard import db, recording_response

router = APIRouter(prefix="/api")
DONE_DAYS = 30
TOO_MANY = "Too many tries. Wait 15 minutes and try again."


async def signed_in(request: Request) -> User:
    uid, version = request.session.get("owner") or ("", 0)
    user = await db(request.app.state.accounts.get, uid) if uid else None
    if not user or user.session_version != version:  # removed, or the password was changed since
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
async def me(user: Owner):
    return {"email": user.email, "name": user.name,
            "businesses": [business_json(b) for b in sorted(user.businesses, key=lambda b: b.name)]}


def check_access(user: User, business_id: str | None) -> None:
    """404, not 403: whether another business's record exists is nobody else's concern."""
    if business_id not in {b.id for b in user.businesses}:
        raise HTTPException(404)


def follow_up(m: Message) -> dict:
    return {"id": m.id, "kind": m.kind, "subject": m.subject, "detail": m.body, "who": m.name,
            "phone": normalize_phone(m.callback_number), "phoneAsGiven": m.callback_number,
            "at": m.created_at.isoformat(), "callId": m.call_id, "facts": m.facts,
            "done": m.done_at is not None, "test": m.call.simulated}


def call_json(c: Call) -> dict:
    return {"id": c.id, "startedAt": c.started_at.isoformat(), "caller": c.caller_number, "language": c.language,
            "outcome": c.outcome or "info", "durationSec": round(c.ai_seconds), "summary": c.summary,
            "hasRecording": bool(c.recording_url),
            "transcript": [{"role": "ai" if x["role"] == "agent" else "caller", "text": x["text"], "at": x["t"]}
                           for x in c.transcript if x["role"] in ("agent", "caller")]}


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
