import asyncio
import copy
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import create_engine, text

from app.business import load_business
from app.config import ROOT, Settings
from app.providers.base import LLMError, Msg, TextDelta, ToolCall, TurnDone, Usage
from app.providers.simulated import SimMedia, TypedSTT
from app.providers.tts import SilentTTS
from app.service import Service

CALLER = "+15205550142"
# Optional: postgresql+psycopg://... of a THROWAWAY database. Its tables are dropped for every test.
PG_URL = os.environ.get("TEST_DATABASE_URL", "")


class ScriptedLLM:
    """Plays back prepared turns and records what it was shown."""
    model = "claude-opus-5-6"

    def __init__(self, *turns, summary="Caller booked a room."):
        self.turns, self.seen, self.summary = list(turns), [], summary

    async def stream(self, system, context, messages, tools):
        self.seen.append(copy.deepcopy(messages))
        self.system, self.context = system, context
        turn = self.turns.pop(0) if self.turns else {"text": "Sure."}
        if turn.get("error"):
            raise LLMError("model down")
        await asyncio.sleep(turn.get("delay", 0))
        for word in turn.get("text", "").split(" "):
            yield TextDelta(word + " ")
            await asyncio.sleep(0)
        calls = [ToolCall(f"t{len(self.seen)}{i}", n, a) for i, (n, a) in enumerate(turn.get("tools", []))]
        yield TurnDone(Msg("assistant", turn.get("text", ""), calls), Usage(100, 20, 1000, 0),
                       turn.get("stop") or ("tools" if calls else "end"))

    async def complete(self, system, prompt):
        if self.summary is None:
            raise LLMError("no summary")
        return self.summary, Usage(200, 20)


class FakeSMS:
    def __init__(self, status="queued"):
        self.sent, self.status = [], status

    async def send(self, to, from_, body):
        self.sent.append((to, from_, body))
        return self.status


class Phone:
    """A test caller on a live session."""

    def __init__(self, svc, business, llm, *, sms=None, tts=None, call=None, caller=CALLER, resumed=False):
        self.svc, self.b, self.llm = svc, business, llm
        self.media, self.stt, self.sms = SimMedia(), TypedSTT(), sms or FakeSMS()
        svc._shared["llm"] = llm
        self.record = call or svc.store.open_call(business, f"CA{id(self)}", caller)[0]
        self.session = svc.session(business, self.record, self.media, stt=self.stt,
                                   tts=tts or SilentTTS(0.001), sms=self.sms, staff_unavailable=resumed)
        self.task = asyncio.create_task(self.session.run())

    @property
    def lines(self):
        return self.session.transcript

    def said(self, role="agent"):
        return " | ".join(x["text"] for x in self.lines if x["role"] == role)

    async def until(self, cond, timeout=5):
        async with asyncio.timeout(timeout):
            while not cond():
                await asyncio.sleep(0.005)

    async def quiet(self):
        """Wait until the agent has finished its turn and playback."""
        s = self.session
        await self.until(lambda: s._stt_ready and s.rec.seconds() > s._protected_until
                         and (not s._turn or s._turn.done()) and s.rec.playback_left() == 0)

    async def say(self, text, lang=None):
        await self.quiet()
        n = self.said("caller").count("|") + len(self.said("caller"))
        self.stt.say(text, lang)
        await self.until(lambda: self.said("caller").count("|") + len(self.said("caller")) > n)

    async def ended(self, timeout=8):
        await asyncio.wait_for(self.task, timeout)
        return self.svc.store.call(self.record.id)

    async def hang_up(self):
        await self.quiet()
        self.media.hang_up()
        return await self.ended()


@pytest.fixture
def settings(tmp_path):
    return Settings(_env_file=None, database_url=PG_URL or f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
                    recording_store=str(tmp_path / "rec"), secret_key="x" * 40, admin_password="test-password",
                    public_base_url="https://agent.test", twilio_auth_token="twilio-token",
                    twilio_account_sid="AC1", cookie_secure=False, filler_seconds=5)


@pytest.fixture
def svc(settings):
    if PG_URL:  # start every test with an empty database
        engine = create_engine(PG_URL)
        with engine.begin() as c:
            c.execute(text("DROP SCHEMA public CASCADE"))
            c.execute(text("CREATE SCHEMA public"))
        engine.dispose()
    s = Service(settings)
    yield s
    s.db.engine.dispose()


@pytest.fixture
def motel(svc):
    return load_business(svc.db, ROOT / "businesses" / "example-motel.yaml")


@pytest.fixture
def restaurant(svc):
    return load_business(svc.db, ROOT / "businesses" / "example-restaurant.yaml")


def local_day(b, days):
    return datetime.now(ZoneInfo(b.timezone)).date() + timedelta(days=days)


def next_weekday(b, weekday):
    d = local_day(b, 1)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d
