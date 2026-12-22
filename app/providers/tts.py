"""ElevenLabs and Amazon Polly voices, both producing telephone audio."""
import asyncio
from collections.abc import AsyncIterator

import audioop
import httpx

from .base import SAMPLE_RATE


class ElevenLabsTTS:
    name = "elevenlabs"
    multilingual = True  # one voice speaks both languages

    def __init__(self, api_key: str, voice_id: str, model: str, client: httpx.AsyncClient | None = None):
        self.voice_id, self.model = voice_id, model
        self._headers = {"xi-api-key": api_key}
        self._http = client or httpx.AsyncClient(timeout=httpx.Timeout(10, connect=3))

    async def stream(self, text: str, language: str, voice_id: str = "") -> AsyncIterator[bytes]:
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id or self.voice_id}/stream"
        async with self._http.stream(
                "POST", url, params={"output_format": "ulaw_8000"}, headers=self._headers,
                json={"text": text, "model_id": self.model, "language_code": language}) as r:
            if r.status_code != 200:
                raise RuntimeError(f"ElevenLabs {r.status_code}: {(await r.aread())[:300]!r}")
            async for chunk in r.aiter_bytes():
                yield chunk


class PollyTTS:
    name = "polly"
    multilingual = False

    def __init__(self, region: str, voices: dict[str, str], client=None, engine: str = "neural"):
        self.voices, self.engine = voices, engine
        if client is None:
            import boto3
            from botocore.config import Config
            client = boto3.client("polly", region_name=region,
                                  config=Config(connect_timeout=3, read_timeout=10))
        self._polly = client

    async def stream(self, text: str, language: str, voice_id: str = "") -> AsyncIterator[bytes]:
        r = await asyncio.to_thread(
            self._polly.synthesize_speech, Engine=self.engine, OutputFormat="pcm",
            SampleRate=str(SAMPLE_RATE), Text=text, VoiceId=voice_id or self.voices[language])
        body, carry = r["AudioStream"], b""
        try:
            while chunk := await asyncio.to_thread(body.read, 3200):
                chunk = carry + chunk
                cut = len(chunk) & ~1  # 16-bit samples: never split one
                carry = chunk[cut:]
                yield audioop.lin2ulaw(chunk[:cut], 2)
        finally:
            body.close()


class SilentTTS:
    """No speech, only silence of a realistic length. Used by the simulator and tests."""
    name = "silent"
    multilingual = True

    def __init__(self, seconds_per_char: float = 0.06):
        self.rate = seconds_per_char

    async def stream(self, text: str, language: str, voice_id: str = "") -> AsyncIterator[bytes]:
        yield b"\xff" * int(len(text) * self.rate * SAMPLE_RATE)
