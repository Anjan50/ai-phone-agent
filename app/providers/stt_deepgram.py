"""Deepgram Flux Multilingual: streaming speech-to-text with built-in turn detection.

Flux decides when the caller has finished, and labels the language of every turn, which is
what makes mid-call English/Spanish switching work.
"""
import json
from collections.abc import AsyncIterator
from urllib.parse import urlencode

import websockets

from .base import SAMPLE_RATE, STTEvent

URL = "wss://api.deepgram.com/v2/listen"
CHUNK = SAMPLE_RATE * 80 // 1000  # Deepgram recommends 80 ms chunks


class DeepgramSTT:
    def __init__(self, api_key: str, keyterms: list[str] = (), url: str = URL):
        params = [("model", "flux-general-multi"), ("encoding", "mulaw"), ("sample_rate", SAMPLE_RATE),
                  ("language_hint", "en"), ("language_hint", "es"), ("eot_timeout_ms", 3000)]
        params += [("keyterm", k) for k in keyterms]
        self._url = f"{url}?{urlencode(params)}"
        self._headers = {"Authorization": f"Token {api_key}"}
        self._buf = bytearray()
        self._ws = None

    async def start(self) -> None:
        self._ws = await websockets.connect(self._url, additional_headers=self._headers, open_timeout=5)

    async def send(self, mulaw: bytes) -> None:
        self._buf += mulaw
        while len(self._buf) >= CHUNK:
            await self._ws.send(bytes(self._buf[:CHUNK]))
            del self._buf[:CHUNK]

    async def events(self) -> AsyncIterator[STTEvent]:
        async for raw in self._ws:
            m = json.loads(raw)
            if m.get("type") == "Error":
                raise RuntimeError(f"Deepgram: {m.get('code')} {m.get('description')}")
            if m.get("type") != "TurnInfo":
                continue
            if m["event"] == "StartOfTurn":
                yield STTEvent("speech_started")
            elif m["event"] == "EndOfTurn":  # text is "" when it was only noise
                lang = next((c[:2] for c in m.get("languages") or [] if c[:2] in ("en", "es")), None)
                yield STTEvent("utterance", m["transcript"].strip(), lang)

    async def close(self) -> None:
        if self._ws:
            await self._ws.close()
