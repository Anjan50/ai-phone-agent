"""JSON for the owner app in web/. Same password and session cookie as the built-in dashboard.

The owner app reaches these through its own address (see rewrites in web/next.config.ts), so there is
no cross-site access to allow, and the SameSite cookie keeps other sites from posting here.
"""
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from ..db import Call, Message, utcnow
from ..store import normalize_phone
from .dashboard import check_password, db, recording

router = APIRouter(prefix="/api")
DONE_DAYS = 30


def signed_in(request: Request) -> None:
    if not request.session.get("user"):
        raise HTTPException(401, "Sign in first.")


private = APIRouter(dependencies=[Depends(signed_in)])


class Login(BaseModel):
    password: Annotated[str, Field(max_length=200)]


@router.post("/login")
async def login(request: Request, body: Login):
    status, error = await check_password(request, body.password)
    return JSONResponse({"error": error}, status)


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


@private.get("/follow-ups")
async def follow_ups(request: Request, business: str):
    rows = await db(request.app.state.service.store.follow_ups, business, utcnow() - timedelta(days=DONE_DAYS))
    return [follow_up(m) for m in rows]


class Done(BaseModel):
    done: bool


@private.post("/follow-ups/{message_id}")
async def set_done(request: Request, message_id: str, body: Done):
    if not await db(request.app.state.service.store.set_message_done, message_id, body.done):
        raise HTTPException(404)
    return {"id": message_id, "done": body.done}


@private.get("/calls/{call_id}")
async def call(request: Request, call_id: str):
    c = await db(request.app.state.service.store.call, call_id)
    if not c:
        raise HTTPException(404)
    return call_json(c)


private.get("/calls/{call_id}/recording")(recording)
router.include_router(private)
