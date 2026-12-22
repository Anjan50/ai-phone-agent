"""Twilio webhooks and the media WebSocket.

voice -> (ring staff first?) -> AI over /media -> after-ai -> hang up, or ring staff
      -> dial-result: staff took it, or back to the AI to take a message
"""
import asyncio
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request, Response, WebSocket

from ..config import get_rates
from ..costs import add_costs
from ..db import Business, Call, utcnow
from ..phrases import say
from ..providers.telephony_twilio import TwilioMedia

router = APIRouter(prefix="/twilio")
log = logging.getLogger(__name__)


async def signed_form(request: Request) -> dict:
    """Only Twilio may call these routes."""
    form = dict(await request.form())
    path = request.url.path + (f"?{request.url.query}" if request.url.query else "")
    if not request.app.state.service.telephony.is_authentic(
            path, form, request.headers.get("X-Twilio-Signature", "")):
        raise HTTPException(403, "bad signature")
    return form


def xml(body: str) -> Response:
    return Response(body, media_type="application/xml")


async def _call(request: Request, call_id: str) -> tuple[Call, Business]:
    call = await asyncio.to_thread(request.app.state.service.store.call, call_id)
    if not call:
        raise HTTPException(404)
    return call, call.business


def _connect_ai(svc, call: Call) -> Response:
    return xml(svc.telephony.connect_ai(call.id, svc.media_token(call.id)))


@router.post("/voice")
async def voice(request: Request, form: dict = Depends(signed_form)):
    svc = request.app.state.service
    b = await asyncio.to_thread(svc.store.business_for_number, form.get("To", ""))
    if not b:
        log.error("call to %s, which belongs to no business", form.get("To"))
        return xml(svc.telephony.say_and_hang_up("Sorry, this number is not set up yet. Goodbye."))
    call, repeats = await asyncio.to_thread(
        svc.store.open_call, b, form["CallSid"], form.get("From", ""), svc.settings.repeat_flag_calls)
    if repeats >= svc.settings.repeat_limit_calls:
        # Stop paying for AI, but never lock out what may be a real customer.
        await asyncio.to_thread(svc.store.update_call, call.id, outcome="dropped", ended_at=utcnow(),
                                flagged=True, summary=f"Repeat caller ({repeats} calls in 24 hours with no "
                                                      "booking). Not answered by the AI.")
        if b.forward_to_human_number:
            return xml(svc.telephony.ring_staff(call.id, b.forward_to_human_number, 25, "repeat"))
        return xml(svc.telephony.say_and_hang_up(say("goodbye", b.language_default), b.language_default))
    known = await asyncio.to_thread(svc.store.caller, b.id, call.caller_number)
    if b.forward_to_human_number and (known and known.staff_first
                                      or b.forwarding_mode == "staff_first" and b.staff_ring_by == "app"):
        return xml(svc.telephony.ring_staff(call.id, b.forward_to_human_number, b.ring_delay_seconds, "first"))
    return _connect_ai(svc, call)


@router.post("/whisper")
async def whisper(request: Request, call_id: str, _: dict = Depends(signed_form)):
    """What staff hear before they are connected."""
    call, b = await _call(request, call_id)
    about = f" About: {call.transfer_reason}." if call.transfer_reason else ""
    return xml(request.app.state.service.telephony.whisper(
        call_id, f"Call for {b.name}.{about} Press any key to take it."))


@router.post("/whisper-accept")
async def whisper_accept(request: Request, call_id: str, _: dict = Depends(signed_form)):
    svc = request.app.state.service
    await asyncio.to_thread(svc.store.update_call, call_id, staff_accepted=True)
    return xml(svc.telephony.bridge())


@router.post("/after-ai")
async def after_ai(request: Request, call_id: str, _: dict = Depends(signed_form)):
    svc = request.app.state.service
    call, b = await _call(request, call_id)
    if call.next_action == "transfer" and b.forward_to_human_number:
        return xml(svc.telephony.ring_staff(call_id, b.forward_to_human_number, 25, "transfer"))
    return xml(svc.telephony.say_and_hang_up())


@router.post("/dial-result")
async def dial_result(request: Request, call_id: str, stage: str, form: dict = Depends(signed_form)):
    svc = request.app.state.service
    call, b = await _call(request, call_id)
    if call.staff_accepted:
        minutes = int(form.get("DialCallDuration") or 0) / 60
        costs = add_costs(call.cost_breakdown, {"transfer": round(
            minutes * get_rates()["transfer_per_minute"], 5)})
        booked = bool(call.bookings)
        await asyncio.to_thread(
            svc.store.update_call, call_id, ended_at=utcnow(), outcome="booked" if booked else "transferred",
            summary=call.summary or "Answered by staff.", cost_breakdown=costs, cost_usd=sum(costs.values()))
        return xml(svc.telephony.say_and_hang_up())
    if form.get("CallStatus") in ("completed", "canceled"):  # the caller hung up while it rang
        await asyncio.to_thread(svc.store.update_call, call_id, ended_at=utcnow(),
                                outcome="booked" if call.bookings else "dropped",
                                summary=(call.summary + " Hung up before staff answered.").strip())
        return xml(svc.telephony.say_and_hang_up())
    if stage == "repeat":
        return xml(svc.telephony.say_and_hang_up(say("goodbye", b.language_default), b.language_default))
    return _connect_ai(svc, call)


@router.websocket("/media")
async def media(ws: WebSocket):
    svc = ws.app.state.service
    await ws.accept()
    # Twilio sends "connected", then "start" with the parameters we put in the TwiML.
    try:
        async with asyncio.timeout(10):
            while (msg := json.loads(await ws.receive_text()))["event"] != "start":
                pass
        start = msg["start"]
        params = start.get("customParameters", {})
        call_id = params.get("call_id", "")
    except Exception:
        return await ws.close(1008)
    call = await asyncio.to_thread(svc.store.call, call_id)
    if not call or not svc.media_token_ok(call_id, params.get("token", "")) \
            or call.provider_call_id != start.get("callSid") or call_id in ws.app.state.live:
        return await ws.close(1008)
    ws.app.state.live.add(call_id)
    try:
        # Second time round on the same call means the transfer went unanswered.
        session = svc.session(call.business, call, TwilioMedia(ws, start["streamSid"]),
                              staff_unavailable=call.next_action == "transfer")
        await asyncio.to_thread(svc.store.update_call, call_id, next_action="hangup")
        await session.run()
    except Exception as e:
        # Closing the socket sends the caller on to after-ai, so point that at a person.
        log.exception("call %s could not run", call_id)
        await asyncio.to_thread(
            svc.store.update_call, call_id, error=f"{type(e).__name__}: {e}"[:500], outcome="dropped",
            summary="The assistant could not start.", ended_at=utcnow(),
            next_action="hangup" if call.next_action == "transfer" else "transfer",
            transfer_reason="the assistant had a technical problem")
    finally:
        ws.app.state.live.discard(call_id)
        svc.sessions.pop(call_id, None)
        try:
            await ws.close()
        except RuntimeError:
            pass  # already closed
