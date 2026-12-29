"""Wires settings, storage and providers together; starts call sessions."""
import asyncio
import hashlib
import hmac
import logging
import uuid
from collections.abc import Callable

from .agent.session import CallSession
from .config import Settings, get_rates
from .db import Business, Call, Database, utcnow
from .providers import factory
from .providers.simulated import SimMedia, TypedSTT
from .providers.telephony_twilio import LogSMS
from .providers.tts import SilentTTS
from .store import Store

log = logging.getLogger(__name__)


class Service:
    """Providers are built on first use, so the dashboard runs before any keys exist.
    Tests replace the make_* attributes."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self.db = Database(settings.database_url)
        self.db.create_tables()
        self.store = Store(self.db)
        self.telephony = factory.make_telephony(settings)
        self.recordings = factory.make_recordings(settings)
        self._shared: dict = {}
        self.sessions: dict[str, CallSession] = {}  # calls in progress, by call id
        self._tests: dict[str, tuple[TypedSTT, SimMedia, asyncio.Task]] = {}
        self.make_llm = lambda: factory.make_llm(settings)
        self.make_tts = lambda: factory.make_tts(settings)
        self.make_sms = lambda: factory.make_sms(settings)
        self.make_stt = lambda b: factory.make_stt(settings, [b.name])

    def shared(self, name: str):
        """One instance per process: keeps connections warm between calls."""
        if name not in self._shared:
            self._shared[name] = getattr(self, f"make_{name}")()
        return self._shared[name]

    async def warm_up(self) -> None:
        """Local models take a while to load; do it before the first caller, not during."""
        try:
            if self.settings.stt_provider == "whisper" and self.settings.tts_provider in ("piper", "windows"):
                from .providers.local_speech import warm_up
                await asyncio.to_thread(warm_up, self.shared("tts"))
            if self.settings.llm_provider == "ollama":
                await self.shared("llm").complete("Reply with one word.", "Ready?")
            log.info("local models are ready")
        except Exception as e:
            log.warning("local models are not ready: %s", e)

    def session(self, business: Business, call: Call, media, *, stt=None, tts=None, sms=None,
                staff_unavailable: bool = False, on_line: Callable | None = None,
                settings: Settings | None = None) -> CallSession:
        if self.settings.llm_provider == "practice" and not call.simulated:
            raise factory.ConfigError("practice mode can't answer real calls; set LLM_PROVIDER")
        self.sessions[call.id] = session = CallSession(
            settings=settings or self.settings, rates=get_rates(), store=self.store, business=business, call=call,
            media=media, stt=stt or self.make_stt(business), tts=tts or self.shared("tts"),
            llm=self.shared("llm"), sms=sms or self.shared("sms"), recordings=self.recordings,
            staff_unavailable=staff_unavailable, on_line=on_line, on_over=lambda: self.sessions.pop(call.id, None))
        return session

    # ---- Typed test calls from the owner app ----
    async def start_test(self, b: Business) -> Call:
        call, _ = await asyncio.to_thread(self.store.open_call, b, f"sim-{uuid.uuid4().hex}", "", 0, True)
        # People type more slowly than they talk, and nothing is spoken aloud.
        slow = self.settings.model_copy(update={"idle_prompt_seconds": 240, "filler_seconds": 60})
        stt, media = TypedSTT(), SimMedia()

        async def run():
            try:
                session = self.session(b, call, media, stt=stt, tts=SilentTTS(0.001), sms=LogSMS(), settings=slow)
                session.record = False  # it would be minutes of silence
                await session.run()
            except Exception as e:
                log.exception("test call failed")
                await asyncio.to_thread(self.store.update_call, call.id, ended_at=utcnow(), outcome="dropped",
                                        error=f"{type(e).__name__}: {e}"[:500], summary="The assistant could not start.")
            finally:
                self._tests.pop(call.id, None)
        self._tests[call.id] = (stt, media, asyncio.create_task(run()))
        return call

    def say_in_test(self, call_id: str, text: str) -> bool:
        if test := self._tests.get(call_id):
            test[0].say(text)
        return bool(test)

    def end_test(self, call_id: str) -> None:
        if test := self._tests.get(call_id):
            test[1].hang_up()

    # ---- Deleting recordings with their calls ----
    def _drop_recording(self, call: Call) -> None:
        if call.recording_url:
            self.recordings.delete(call.recording_url)

    def delete_call(self, call_id: str) -> None:
        if call := self.store.call(call_id):
            self._drop_recording(call)  # first, so a failure leaves something to retry
            self.store.delete_call(call_id)

    def wipe_expired(self) -> int:
        """Remove recordings and transcripts past each business's own limit. The one-line summary stays."""
        calls = self.store.expired_calls()
        for c in calls:
            self._drop_recording(c)
            self.store.update_call(c.id, recording_url="", transcript=[], wiped=True)
        return len(calls)

    # The media WebSocket is a public URL. This token proves we issued it for this very call.
    def media_token(self, call_id: str) -> str:
        return hmac.new(self.settings.secret_key.encode(), f"media:{call_id}".encode(),
                        hashlib.sha256).hexdigest()

    def media_token_ok(self, call_id: str, token: str) -> bool:
        return hmac.compare_digest(self.media_token(call_id).encode(), token.encode())
