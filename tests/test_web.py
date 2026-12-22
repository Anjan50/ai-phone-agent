"""Twilio webhooks, the media socket, and the dashboard, over HTTP."""
import base64
import json
import re

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from twilio.request_validator import RequestValidator

from app.main import create_app
from app.providers.simulated import TypedSTT
from app.providers.tts import SilentTTS

from .conftest import CALLER, FakeSMS, ScriptedLLM


@pytest.fixture
def web(svc, settings, motel, restaurant):
    svc._shared.update(llm=ScriptedLLM(), tts=SilentTTS(0.001), sms=FakeSMS())
    with TestClient(create_app(settings, svc), base_url="https://agent.test", follow_redirects=False) as c:
        yield c


def twilio(web, path, **form):
    form = {"CallSid": "CA9", "From": CALLER, "To": "+15205550199", "CallStatus": "in-progress", **form}
    sig = RequestValidator("twilio-token").compute_signature("https://agent.test" + path, form)
    return web.post(path, data=form, headers={"X-Twilio-Signature": sig})


def ids(xml):
    return {k: re.search(rf'name="{k}" value="(\w+)"', xml).group(1) for k in ("call_id", "token")}


def start(params, sid="CA9"):
    return json.dumps({"event": "start", "start": {"streamSid": "MZ1", "callSid": sid, "customParameters": params}})


def test_unsigned_webhooks_are_refused(web):
    for path in ("voice", "after-ai?call_id=x", "dial-result?call_id=x&stage=first", "whisper?call_id=x", "whisper-accept?call_id=x"):
        assert web.post(f"/twilio/{path}", data={"CallSid": "x"}).status_code == 403


def test_carrier_forwarded_call_goes_straight_to_ai(web):
    xml = twilio(web, "/twilio/voice").text
    assert "wss://agent.test/twilio/media" in xml and "<Dial" not in xml
    assert ids(xml) == ids(twilio(web, "/twilio/voice").text)  # a retried webhook reuses the call


def test_app_rings_staff_first_then_ai(web, svc):
    xml = twilio(web, "/twilio/voice", To="+12105550199").text
    assert 'timeout="15"' in xml and "+12105550111" in xml and "<Connect" not in xml
    call = svc.store.call_by_provider_id("CA9")
    result = f"/twilio/dial-result?call_id={call.id}&stage=first"
    assert "<Connect" in twilio(web, result, DialCallStatus="completed").text  # voicemail picked up, no key pressed
    twilio(web, f"/twilio/whisper-accept?call_id={call.id}")
    assert "<Hangup" in twilio(web, result, DialCallStatus="completed", DialCallDuration="120").text
    call = svc.store.call(call.id)
    assert call.outcome == "transferred" and call.cost_breakdown["transfer"] == 0.028


def test_transfer_whispers_the_reason(web, svc):
    twilio(web, "/twilio/voice")
    call = svc.store.call_by_provider_id("CA9")
    assert "<Dial" not in twilio(web, f"/twilio/after-ai?call_id={call.id}").text
    svc.store.update_call(call.id, next_action="transfer", transfer_reason="Refund <now>")
    assert "+15205550111" in twilio(web, f"/twilio/after-ai?call_id={call.id}").text
    assert "Refund &lt;now&gt;" in twilio(web, f"/twilio/whisper?call_id={call.id}").text


def test_repeat_callers_are_flagged_then_limited(web, svc, motel):
    for i in range(8):
        c, _ = svc.store.open_call(motel, f"old{i}", CALLER, 4)
        svc.store.update_call(c.id, outcome="info")
    assert [svc.store.call_by_provider_id(f"old{i}").flagged for i in (3, 4)] == [False, True]
    xml = twilio(web, "/twilio/voice").text
    assert "<Connect" not in xml and "+15205550111" in xml  # staff, not AI, and not a dead end
    assert "<Connect" in twilio(web, "/twilio/voice", CallSid="CA10", From="+15205550177").text


def test_unknown_number(web):
    assert "not set up" in twilio(web, "/twilio/voice", To="+19995550000").text


def test_media_socket_runs_a_call(web, svc):
    stt = TypedSTT()
    svc.make_stt = lambda b: stt
    svc._shared["llm"] = ScriptedLLM({"text": "Goodbye!", "tools": [("end_call", {})]})
    params = ids(twilio(web, "/twilio/voice").text)
    with web.websocket_connect("/twilio/media") as ws:
        ws.send_text(json.dumps({"event": "connected"}))
        ws.send_text(start(params))
        out = json.loads(ws.receive_text())
        assert out["event"] == "media" and out["streamSid"] == "MZ1" and base64.b64decode(out["media"]["payload"])
        ws.send_text(json.dumps({"event": "media", "media": {"payload": base64.b64encode(b"\xff" * 160).decode()}}))
        stt.say("Bye")
        while (m := json.loads(ws.receive_text()))["event"] != "mark":
            pass
        ws.send_text(json.dumps(m))
        with pytest.raises(WebSocketDisconnect):
            while True:
                ws.receive_text()
    web.get("/healthz")
    call = svc.store.call(params["call_id"])
    assert call.next_action == "hangup" and "Goodbye!" in str(call.transcript)


@pytest.mark.parametrize("spoil", [{"token": "0" * 64}, {"call_id": "nope"}, {"sid": "CAother"}], ids=str)
def test_media_socket_refuses_strangers(web, svc, spoil):
    svc.make_stt = lambda b: TypedSTT()  # everything else works, so only the checks can refuse
    params = ids(twilio(web, "/twilio/voice").text)
    sid = spoil.get("sid", "CA9")
    with web.websocket_connect("/twilio/media") as ws:
        ws.send_text(start({**params, **spoil}, sid))
        with pytest.raises(WebSocketDisconnect):
            ws.receive_text()


def test_missing_provider_key_sends_the_caller_to_staff(web, svc):
    params = ids(twilio(web, "/twilio/voice").text)  # no DEEPGRAM_API_KEY in test settings
    with web.websocket_connect("/twilio/media") as ws:
        ws.send_text(start(params))
        with pytest.raises(WebSocketDisconnect):
            ws.receive_text()
    assert "+15205550111" in twilio(web, f"/twilio/after-ai?call_id={params['call_id']}").text


def test_dashboard_needs_login(web, svc, motel):
    c, _ = svc.store.open_call(motel, "x", CALLER)
    for path in ("/", "/bookings", "/businesses", "/simulator", f"/calls/{c.id}", f"/calls/{c.id}/recording"):
        assert web.get(path).headers.get("location") == "/login"
    assert web.post("/login", data={"password": "wrong"}).status_code == 401
    with pytest.raises(WebSocketDisconnect):
        with web.websocket_connect(f"wss://agent.test/simulator/ws?business={motel.id}", headers={"origin": "https://agent.test"}) as ws:
            ws.receive_text()


def test_simulator_and_pages(web, svc, motel):
    web.post("/login", data={"password": "test-password"})
    svc._shared["llm"] = ScriptedLLM({"text": "Bye now.", "tools": [("end_call", {})]})
    url = f"wss://agent.test/simulator/ws?business={motel.id}&caller=%2B15205550142"
    with pytest.raises(WebSocketDisconnect):
        with web.websocket_connect(url, headers={"origin": "https://evil.test"}) as ws:
            ws.receive_text()
    with web.websocket_connect(url, headers={"origin": "https://agent.test"}) as ws:
        ws.send_text("<script>alert(1)</script> goodbye")
        while "end" not in (m := ws.receive_json()):
            pass
    assert m["error"] == ""
    html = web.get(f"/calls/{m['end']}").text
    assert "Bye now." in html and "&lt;script&gt;" in html and "<script>alert" not in html and "simulated" in html
    for path in ("/", "/bookings", "/businesses", "/simulator"):
        assert web.get(path).status_code == 200
    r = web.get(f"/calls/{m['end']}/recording", headers={"Range": "bytes=0-3"})
    assert r.status_code == 206 and r.content == b"RIFF"


def test_password_guessing_is_locked_out(web):
    for _ in range(5):
        assert web.post("/login", data={"password": "nope"}).status_code == 401
    assert web.post("/login", data={"password": "test-password"}).status_code == 429
    assert web.get("/").headers["location"] == "/login"


def test_security_headers_and_health(web, svc, monkeypatch):
    r = web.get("/login")
    assert "default-src 'self'" in r.headers["content-security-policy"] and r.headers["cache-control"] == "no-store"
    assert "onchange" not in r.text and web.get("/healthz").json()["ok"] is True

    def down():
        raise OSError("database down")
    monkeypatch.setattr(svc.db, "ping", down)
    assert web.get("/healthz").status_code == 503
