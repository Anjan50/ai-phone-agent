"""Twilio: webhook validation, call-control XML, media WebSocket, SMS."""
import asyncio
import base64
import json
import logging
from collections.abc import AsyncIterator

from twilio.base.exceptions import TwilioException
from twilio.request_validator import RequestValidator
from twilio.rest import Client
from twilio.twiml.voice_response import Connect, Dial, Gather, VoiceResponse

from .base import MediaEvent

log = logging.getLogger(__name__)
SAY_VOICE = {"en": {"language": "en-US"}, "es": {"language": "es-US"}}


class TwilioTelephony:
    def __init__(self, account_sid: str, auth_token: str, base_url: str, ws_base_url: str):
        self.base, self.ws_base = base_url, ws_base_url
        self._validator = RequestValidator(auth_token)
        self._has_token = bool(auth_token)
        self._auth = (account_sid, auth_token)

    def is_authentic(self, path_and_query: str, form: dict, signature: str) -> bool:
        return self._has_token and self._validator.validate(self.base + path_and_query, form, signature)

    # ---- Call control ----
    def connect_ai(self, call_id: str, token: str) -> str:
        r = VoiceResponse()
        connect = Connect()
        stream = connect.stream(url=f"{self.ws_base}/twilio/media")
        stream.parameter(name="call_id", value=call_id)
        stream.parameter(name="token", value=token)
        r.append(connect)
        # Reached when our side closes the stream: hang up or transfer, as the call decided.
        r.redirect(f"{self.base}/twilio/after-ai?call_id={call_id}", method="POST")
        return str(r)

    def ring_staff(self, call_id: str, number: str, timeout: int, stage: str, say: str = "",
                   lang: str = "en") -> str:
        """Dial staff. They must press 1, so voicemail never swallows a caller."""
        r = VoiceResponse()
        if say:
            r.say(say, **SAY_VOICE[lang])
        dial = Dial(timeout=timeout, method="POST",
                    action=f"{self.base}/twilio/dial-result?call_id={call_id}&stage={stage}")
        dial.number(number, url=f"{self.base}/twilio/whisper?call_id={call_id}", method="POST")
        r.append(dial)
        return str(r)

    def whisper(self, call_id: str, text: str) -> str:
        r = VoiceResponse()
        gather = Gather(num_digits=1, timeout=8, method="POST",
                        action=f"{self.base}/twilio/whisper-accept?call_id={call_id}")
        gather.say(text)
        r.append(gather)
        r.hangup()
        return str(r)

    @staticmethod
    def bridge() -> str:
        return str(VoiceResponse())  # empty response: the two legs are joined

    @staticmethod
    def say_and_hang_up(text: str = "", lang: str = "en") -> str:
        r = VoiceResponse()
        if text:
            r.say(text, **SAY_VOICE[lang])
        r.hangup()
        return str(r)

    # ---- SMS ----
    async def send(self, to: str, from_: str, body: str) -> str:
        try:
            m = await asyncio.to_thread(
                lambda: Client(*self._auth).messages.create(to=to, from_=from_, body=body))
            return m.status or "queued"
        except TwilioException as e:
            log.error("SMS failed: %s", e)
            return f"failed: {getattr(e, 'msg', None) or e}"[:200]


class LogSMS:
    async def send(self, to: str, from_: str, body: str) -> str:
        log.info("SMS (not sent, SMS_PROVIDER=log) %s -> %s: %s", from_, to, body)
        return "logged only"


class TwilioMedia:
    """MediaTransport over a Twilio bidirectional Media Stream."""

    def __init__(self, ws, stream_sid: str):
        self.ws, self.sid = ws, stream_sid

    async def events(self) -> AsyncIterator[MediaEvent]:
        async for raw in self.ws.iter_text():
            m = json.loads(raw)
            if m["event"] == "media":
                yield MediaEvent("audio", audio=base64.b64decode(m["media"]["payload"]))
            elif m["event"] == "mark":
                yield MediaEvent("mark", mark=m["mark"]["name"])
            elif m["event"] == "stop":
                break
        yield MediaEvent("stop")

    async def _send(self, event: str, **body) -> None:
        await self.ws.send_text(json.dumps({"event": event, "streamSid": self.sid, **body}))

    async def send_audio(self, mulaw: bytes) -> None:
        await self._send("media", media={"payload": base64.b64encode(mulaw).decode()})

    async def send_mark(self, name: str) -> None:
        await self._send("mark", mark={"name": name})

    async def clear(self) -> None:
        await self._send("clear")

    async def close(self) -> None:
        await self.ws.close()
