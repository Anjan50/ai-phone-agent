"""Server-rendered dashboard: calls, bookings, businesses, simulator."""
import asyncio
import hmac
import logging
import time
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response, WebSocket
from fastapi.responses import RedirectResponse
from fastapi.templating import Jinja2Templates
from starlette.websockets import WebSocketDisconnect

from ..business import hours_text
from ..config import ROOT
from ..phrases import booking_text
from ..providers.simulated import SimMedia, TypedSTT
from ..providers.telephony_twilio import LogSMS
from ..providers.tts import SilentTTS
from ..store import normalize_phone

router = APIRouter()
log = logging.getLogger(__name__)
templates = Jinja2Templates(ROOT / "app" / "templates")
PAGE = 50


def _phone(n: str) -> str:
    return f"({n[2:5]}) {n[5:8]}-{n[8:]}" if n.startswith("+1") and len(n) == 12 else n or "Hidden number"


def _duration(seconds: float) -> str:
    return f"{int(seconds) // 60}:{int(seconds) % 60:02d}"


templates.env.filters.update(
    phone=_phone, duration=_duration,
    local=lambda dt, tz: dt.astimezone(ZoneInfo(tz)).strftime("%a %b %d, %I:%M %p %Z").replace(" 0", " "),
    money=lambda v: f"${v:.3f}" if v < 1 else f"${v:,.2f}")
templates.env.globals.update(booking_text=booking_text, hours_text=hours_text)


class LoginNeeded(Exception):
    pass


def login_required(request: Request) -> None:
    if not request.session.get("user"):
        raise LoginNeeded


def page(request: Request, name: str, **ctx) -> Response:
    return templates.TemplateResponse(request, name, ctx)


async def db(fn, *args, **kw):
    return await asyncio.to_thread(fn, *args, **kw)


@router.get("/login")
async def login_form(request: Request):
    return page(request, "login.html", error="")


async def check_password(request: Request, password: str) -> tuple[int, str]:
    """Signs the browser in, or returns the status and the reason it can't."""
    expected = request.app.state.service.settings.admin_password
    who, now = request.client.host if request.client else "", time.monotonic()
    # One password guards callers' details, so slow down guessing: 5 misses, then a 15-minute wait.
    failures = request.app.state.login_failures
    recent = [t for t in failures.get(who, []) if now - t < 900]
    if len(recent) >= 5:
        return 429, "Too many tries. Wait 15 minutes and try again."
    if not hmac.compare_digest(password.encode(), expected.encode()):
        if len(failures) > 10_000:
            failures.clear()
        failures[who] = [*recent, now]
        log.warning("failed dashboard sign-in")
        return 401, "That password isn't right."
    failures.pop(who, None)
    request.session.clear()
    request.session["user"] = "admin"
    return 200, ""


@router.post("/login")
async def login(request: Request, password: str = Form()):
    status, error = await check_password(request, password)
    if error:
        return templates.TemplateResponse(request, "login.html", {"error": error}, status)
    return RedirectResponse("/", 303)


@router.post("/logout")
async def logout(request: Request):
    request.session.clear()
    return RedirectResponse("/login", 303)


private = APIRouter(dependencies=[Depends(login_required)])


@private.get("/")
async def calls(request: Request, business: str = "", outcome: str = "", p: int = 1):
    store = request.app.state.service.store
    p = max(1, p)
    rows = await db(store.calls, business, outcome, PAGE + 1, (p - 1) * PAGE)
    now = datetime.now(timezone.utc)
    today, month = await db(store.cost_since, now - timedelta(hours=24)), \
        await db(store.cost_since, now - timedelta(days=30))
    return page(request, "calls.html", tab="calls", calls=rows[:PAGE], more=len(rows) > PAGE, p=p,
                businesses=await db(store.businesses), business=business, outcome=outcome,
                today=today, month=month)


@private.get("/calls/{call_id}")
async def call_detail(request: Request, call_id: str):
    call = await db(request.app.state.service.store.call, call_id)
    if not call:
        raise HTTPException(404)
    return page(request, "call.html", tab="calls", call=call, b=call.business)


@private.get("/calls/{call_id}/recording")
async def recording(request: Request, call_id: str):
    svc = request.app.state.service
    call = await db(svc.store.call, call_id)
    if not call or not call.recording_url:
        raise HTTPException(404)
    try:
        wav = await db(svc.recordings.load, call.recording_url)
    except FileNotFoundError:
        raise HTTPException(404, "The recording file is missing.") from None
    headers = {"Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600"}
    rng = request.headers.get("range", "")
    if rng.startswith("bytes=") and "," not in rng:  # browsers need ranges to seek
        first, _, last = rng[6:].partition("-")
        try:
            start = int(first) if first else max(0, len(wav) - int(last))
            end = min(int(last), len(wav) - 1) if first and last else len(wav) - 1
        except ValueError:
            raise HTTPException(416) from None
        if start > end:
            raise HTTPException(416)
        headers["Content-Range"] = f"bytes {start}-{end}/{len(wav)}"
        return Response(wav[start:end + 1], 206, headers, "audio/wav")
    return Response(wav, 200, headers, "audio/wav")


@private.get("/bookings")
async def bookings(request: Request, business: str = "", past: bool = False):
    store = request.app.state.service.store
    # A day of slack covers every timezone.
    since = None if past else (datetime.now(timezone.utc) - timedelta(days=1)).date()
    return page(request, "bookings.html", tab="bookings", bookings=await db(store.bookings, business, since),
                businesses=await db(store.businesses), business=business, past=past)


@private.post("/bookings/{booking_id}/status")
async def booking_status(request: Request, booking_id: str, status: str = Form()):
    if status not in ("confirmed", "cancelled"):
        raise HTTPException(400)
    try:
        await db(request.app.state.service.store.update_booking, booking_id, status=status)
    except AttributeError:
        raise HTTPException(404) from None
    return RedirectResponse("/bookings", 303)


@private.get("/businesses")
async def businesses(request: Request):
    return page(request, "businesses.html", tab="businesses",
                businesses=await db(request.app.state.service.store.businesses))


@private.get("/simulator")
async def simulator(request: Request):
    return page(request, "simulator.html", tab="simulator",
                microphone=request.app.state.service.settings.stt_provider == "whisper",
                practice=request.app.state.service.settings.llm_provider == "practice",
                businesses=await db(request.app.state.service.store.businesses))


@router.websocket("/simulator/ws")
async def simulator_ws(ws: WebSocket, business: str, caller: str = "", voice: int = 0):
    # Cookies travel with cross-site WebSockets, so check where the page came from.
    if not ws.session.get("user") or urlparse(ws.headers.get("origin", "")).netloc != ws.headers.get("host"):
        return await ws.close(1008)
    await ws.accept()
    svc = ws.app.state.service
    b = await db(svc.store.business, business)
    if not b:
        return await ws.close(1008)
    lines = asyncio.Queue()
    # Speaking uses free local speech only, so trying it can never cost money.
    voice = voice and svc.settings.stt_provider == "whisper"
    media = SimMedia(lines.put_nowait if voice else None)

    async def send(item):
        await (ws.send_bytes(item) if isinstance(item, bytes) else ws.send_json(item))

    async def sender():
        while True:
            await send(await lines.get())

    async def receiver():
        try:
            while True:
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    return
                if voice:
                    if len(audio := msg.get("bytes") or b"") <= 8000:
                        media.caller_audio(audio)
                elif text := (msg.get("text") or "").strip():
                    stt.say(text[:1000])
        finally:
            media.hang_up()

    call, _ = await db(svc.store.open_call, b, f"sim-{uuid.uuid4().hex}", normalize_phone(caller), 0, True)
    tasks = [asyncio.create_task(sender())]
    end = {"end": call.id, "error": ""}
    try:
        stt = svc.make_stt(b) if voice else TypedSTT()
        tasks.append(asyncio.create_task(receiver()))
        await svc.session(b, call, media, stt=stt, tts=None if voice else SilentTTS(), sms=LogSMS(),
                          on_line=lambda line: lines.put_nowait(dict(line))).run()
        end["error"] = (await db(svc.store.call, call.id)).error
    except Exception as e:
        log.exception("simulated call failed")
        end["error"] = f"{type(e).__name__}: {e}"
        await db(svc.store.update_call, call.id, ended_at=datetime.now(timezone.utc), outcome="dropped",
                 error=end["error"][:500], summary="The assistant could not start.")
    finally:
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        try:
            while not lines.empty():
                await send(lines.get_nowait())
            await ws.send_json(end)
            await ws.close()
        except (RuntimeError, WebSocketDisconnect):
            pass  # the tab was closed


router.include_router(private)
