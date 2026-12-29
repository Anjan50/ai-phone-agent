"""Free local speech and the microphone call. Model files are faked; the voice detector is real."""
import asyncio
import json
import math
import random
import struct
import time
from types import SimpleNamespace as NS

import audioop
import pytest

from app.providers.tts import SilentTTS

from .conftest import ScriptedLLM
from .test_web import web  # noqa: F401

pytest.importorskip("faster_whisper")
from app.providers import local_speech  # noqa: E402
from app.providers.local_speech import PiperTTS, WhisperSTT, _to_phone  # noqa: E402


class Engine:
    def __init__(self, *heard):
        self.heard, self.seconds = list(heard), []

    def hear(self, audio, hint, names):
        self.seconds.append(len(audio) / 16000)
        return self.heard.pop(0)


async def listen(monkeypatch, engine, *spans):
    """spans: (is_speech, seconds). The voice detector's verdict is scripted."""
    stt = WhisperSTT(["Casa"], engine)
    await stt.start()
    for speech, seconds in spans:
        monkeypatch.setattr(stt, "_is_speech", lambda s=speech: s)
        for _ in range(int(seconds * 50)):
            await stt.send(b"\xff" * 160)
        await asyncio.sleep(0.05)  # a real call leaves time to transcribe
    await stt.close()
    return [e async for e in stt.events()]


async def test_turns_end_after_a_pause_and_keep_their_beginning(monkeypatch):
    engine = Engine(("Hola", "es"), ("", "en"))
    got = await listen(monkeypatch, engine, (False, 2), (True, 1), (False, 1), (True, 0.5), (False, 1))
    assert [(e.kind, e.text, e.language) for e in got] == [
        ("speech_started", "", None), ("utterance", "Hola", "es"),
        ("speech_started", "", None), ("utterance", "", None)]
    assert 1.9 < engine.seconds[0] < 2.4  # half a second before the words, and the pause after


async def test_a_click_is_not_speech_and_long_turns_are_cut(monkeypatch):
    assert await listen(monkeypatch, Engine(), (False, 1), (True, 0.1), (False, 1)) == []
    engine = Engine(("a", "en"), ("b", "en"))
    got = await listen(monkeypatch, engine, (True, 30), (False, 1))
    assert [e.text for e in got if e.kind == "utterance"] == ["a", "b"] and max(engine.seconds) <= 25.2


async def test_real_detector_ignores_silence_and_hiss():
    stt = WhisperSTT([], Engine())
    await stt.start()
    rnd = random.Random(1)
    for i in range(150):
        pcm = struct.pack("<160h", *(int(rnd.gauss(0, 200 if i > 75 else 0)) for _ in range(160)))
        await stt.send(audioop.lin2ulaw(pcm, 2))
    assert stt._events.empty()
    await stt.close()


async def test_piper_makes_phone_audio():
    tone = struct.pack("<22050h", *(int(8000 * math.sin(2 * math.pi * 440 * i / 22050)) for i in range(22050)))
    tts = PiperTTS(lambda lang: NS(synthesize=lambda text: [NS(audio_int16_bytes=tone, sample_rate=22050)] * 2))
    out = [c async for c in tts.stream("Hi. There.", "en")]
    assert len(out) == 2 and abs(len(out[0]) - 8000) < 5
    assert 5000 < audioop.rms(audioop.ulaw2lin(out[0], 2), 2) < 6000
    hiss = struct.pack("<22050h", *(int(8000 * math.sin(2 * math.pi * 6000 * i / 22050)) for i in range(22050)))
    assert audioop.rms(audioop.ulaw2lin(_to_phone(hiss, 22050), 2), 2) < 400  # would alias to 2 kHz otherwise


def test_missing_models_say_what_to_do(monkeypatch, tmp_path):
    monkeypatch.setattr(local_speech, "WHISPER", tmp_path / "whisper-small")
    monkeypatch.setattr("faster_whisper.download_model", lambda *a, **k: str(tmp_path))  # no copy elsewhere either
    with pytest.raises(RuntimeError, match="app.cli local"):
        local_speech.Whisper()


def test_microphone_call(web, svc, motel, monkeypatch):  # noqa: F811
    web.post("/login", data={"password": "test-password"})
    assert 'id="mic"' not in web.get("/simulator").text
    svc.settings.stt_provider = "whisper"
    assert 'id="mic"' in web.get("/simulator").text
    monkeypatch.setattr(WhisperSTT, "_is_speech", lambda self: any(self._pcm[-200:]))
    svc.make_stt = lambda b: WhisperSTT([b.name], Engine(("goodbye", "en")))
    svc._shared.update(llm=ScriptedLLM({"text": "Bye now.", "tools": [("end_call", {})]}), tts=SilentTTS(0.001))
    heard, said = 0, []
    with web.websocket_connect(f"wss://agent.test/simulator/ws?business={motel.id}&voice=1",
                               headers={"origin": "https://agent.test"}) as ws:
        sent = False
        while True:
            m = ws.receive()
            if m.get("bytes"):
                heard += len(m["bytes"])
                continue
            m = json.loads(m["text"])
            if "end" in m:
                break
            said.append(m.get("text", ""))
            if not sent and m.get("role") == "agent":
                sent = True
                time.sleep(0.3)  # the recognizer opens during the greeting
                for i in range(100):
                    ws.send_bytes((b"\x20" if i < 40 else b"\xff") * 160)
    assert m["error"] == "" and heard > 0 and "goodbye" in said and any("Bye now." in s for s in said)
