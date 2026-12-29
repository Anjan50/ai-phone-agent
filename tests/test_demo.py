"""The demo to show people, and the spoken test call in the owner app."""
import json
import time

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import demo
from app.config import Settings
from app.providers.tts import SilentTTS

from .conftest import ScriptedLLM
from .test_accounts import sign_in
from .test_web import web  # noqa: F401

# ruff: noqa: F811


@pytest.fixture
def client(tmp_path):
    settings = Settings(_env_file=None, database_url=f"sqlite:///{(tmp_path / 'demo.db').as_posix()}", recording_store=str(tmp_path / "rec"),
                        secret_key="x" * 40, admin_password="test-password", cookie_secure=False, llm_provider="practice",
                        sms_provider="log", owner_app_url=demo.URL)
    app = demo.create_demo(settings)
    with TestClient(app, base_url=demo.URL) as c:
        yield c
    app.state.service.db.engine.dispose()


def test_demo_opens_signed_in_with_a_month_of_samples(client):
    assert client.get("/api/me").status_code == 401
    r = client.get("/api/demo", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == f"{demo.URL}/dashboard"
    shops = client.get("/api/me").json()["businesses"]
    assert [b["name"] for b in shops] == ["Casa Verde", "Desert Rose Motel"]
    for b in shops:
        def get(what, q=f"?business={b['id']}"):
            r = client.get(f"/api/{what}{q}")
            assert r.status_code == 200
            return r.json()
        assert "Sample" in b["city"]  # anyone looking can tell it's made up
        assert len(get("calls")) > 50 and len(get("follow-ups")) == 2 and len(get("guests")) >= 5
        assert get("insights")["calls"] > 5 and len(get("insights")["gaps"]) == 2
        assert all(k["spot"] for k in get("bookings"))
    assert len(client.get(f"/api/orders?business={shops[0]['id']}").json()) == 2


def test_demo_takes_a_booking(client):
    client.get("/api/demo", follow_redirects=False)
    b = client.get("/api/me").json()["businesses"][0]["id"]
    before = len(client.get(f"/api/bookings?business={b}").json())
    call = client.post(f"/api/test-calls?business={b}").json()["id"]
    for words in ("I'd like a table for four tomorrow at 7 PM", "Jordan", "Yes, that's right"):
        said = len(client.get(f"/api/test-calls/{call}").json()["lines"])
        client.post(f"/api/test-calls/{call}/say", json={"text": words})
        for _ in range(100):
            lines = client.get(f"/api/test-calls/{call}").json()["lines"]
            if len(lines) > said + 1 and lines[-1]["role"] == "ai":
                break
            time.sleep(0.05)
        time.sleep(0.2)
    assert client.get(f"/api/test-calls/{call}").json()["lines"][-1]["text"].startswith("You're booked")
    assert len(client.get(f"/api/bookings?business={b}").json()) == before + 1


def test_the_demo_door_is_not_on_a_real_server(web):
    assert web.get("/api/demo").status_code == 404


TALK = "wss://agent.test/api/test-calls/talk?business="
APP = {"origin": "http://localhost:3100"}


def refused(web, url, headers):
    with pytest.raises(WebSocketDisconnect):
        with web.websocket_connect(url, headers=headers):
            pass


def test_only_the_owner_can_talk_and_only_for_free(web, svc, motel, restaurant):
    refused(web, TALK + motel.id, APP)  # not signed in
    sign_in(web, svc, motel)
    refused(web, TALK + motel.id, APP)  # listening would cost money
    svc.settings.stt_provider = "whisper"
    refused(web, TALK + restaurant.id, APP)  # someone else's
    refused(web, TALK + motel.id, {"origin": "https://evil.example"})
    assert web.get("/api/me").json()["businesses"][0]["talk"] is True


def test_owner_talks_to_it(web, svc, motel, monkeypatch):
    pytest.importorskip("faster_whisper")
    from app.providers.local_speech import WhisperSTT

    from .test_local import Engine
    sign_in(web, svc, motel)
    svc.settings.stt_provider = "whisper"
    monkeypatch.setattr(WhisperSTT, "_is_speech", lambda self: any(self._pcm[-200:]))
    svc.make_stt = lambda b: WhisperSTT([b.name], Engine(("goodbye", "en")))
    svc._shared.update(llm=ScriptedLLM({"text": "Bye now.", "tools": [("end_call", {})]}), tts=SilentTTS(0.001))
    call, heard, sent = "", 0, False
    with web.websocket_connect(TALK + motel.id, headers=APP) as ws:
        while True:
            m = ws.receive()
            if m.get("bytes"):
                heard += len(m["bytes"])
                continue
            m = json.loads(m["text"])
            if "end" in m:
                break
            call = m.get("call", call)
            if not sent and m.get("role") == "agent":
                sent = True
                time.sleep(0.3)
                for i in range(100):
                    ws.send_bytes((b"\x20" if i < 40 else b"\xff") * 160)
    assert m == {"end": call, "error": ""} and heard > 0
    seen = web.get(f"/api/calls/{call}").json()
    assert seen["test"] and seen["hasRecording"] and any("goodbye" in x["text"] for x in seen["transcript"])
