"""Wires settings, storage and providers together; starts call sessions."""
import asyncio
import hashlib
import hmac
import logging
from collections.abc import Callable

from .agent.session import CallSession
from .config import Settings, get_rates
from .db import Business, Call, Database
from .providers import factory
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
            if self.settings.stt_provider == "whisper" and self.settings.tts_provider == "piper":
                from .providers.local_speech import warm_up
                await asyncio.to_thread(warm_up, self.shared("tts"))
            if self.settings.llm_provider == "ollama":
                await self.shared("llm").complete("Reply with one word.", "Ready?")
            log.info("local models are ready")
        except Exception as e:
            log.warning("local models are not ready: %s", e)

    def session(self, business: Business, call: Call, media, *, stt=None, tts=None, sms=None,
                staff_unavailable: bool = False, on_line: Callable | None = None) -> CallSession:
        if self.settings.llm_provider == "practice" and not call.simulated:
            raise factory.ConfigError("practice mode can't answer real calls; set LLM_PROVIDER")
        return CallSession(
            settings=self.settings, rates=get_rates(), store=self.store, business=business, call=call,
            media=media, stt=stt or self.make_stt(business), tts=tts or self.shared("tts"),
            llm=self.shared("llm"), sms=sms or self.shared("sms"), recordings=self.recordings,
            staff_unavailable=staff_unavailable, on_line=on_line)

    # The media WebSocket is a public URL. This token proves we issued it for this very call.
    def media_token(self, call_id: str) -> str:
        return hmac.new(self.settings.secret_key.encode(), f"media:{call_id}".encode(),
                        hashlib.sha256).hexdigest()

    def media_token_ok(self, call_id: str, token: str) -> bool:
        return hmac.compare_digest(self.media_token(call_id).encode(), token.encode())
