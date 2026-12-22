"""Amazon Transcribe streaming, for keeping speech-to-text on AWS credit.

Transcribe has no turn detection, so a turn ends when final results stop arriving for
END_OF_TURN seconds. That makes replies slower than Deepgram Flux. The AWS SDK used here is
in developer preview.
"""
import asyncio
import contextlib
from collections.abc import AsyncIterator

import audioop

from .base import SAMPLE_RATE, STTEvent

END_OF_TURN = 0.7
START_TIMEOUT = 6


def _credentials():
    """boto3's credential chain: same sign-in as the rest of the app, refreshed when it expires."""
    import boto3
    c = boto3.Session().get_credentials()
    if c is None:
        raise RuntimeError("no AWS credentials for Transcribe")
    return c.get_frozen_credentials()


class TranscribeSTT:
    def __init__(self, region: str):
        self.region = region
        self._queue: asyncio.Queue = asyncio.Queue()
        self._reader = self._client = self._stream = None

    async def start(self) -> None:
        async with asyncio.timeout(START_TIMEOUT):  # a stuck connection must not strand a caller
            await self._start()

    async def _start(self) -> None:
        from aws_sdk_transcribe_streaming import (AsyncTranscribeStreamingClient,
                                                  AsyncTranscribeStreamingConfig)
        from aws_sdk_transcribe_streaming.models import MediaEncoding
        from smithy_http.aio.crt import AWSCRTHTTPClient

        c = await asyncio.to_thread(_credentials)
        config = await AsyncTranscribeStreamingConfig.resolve(
            region=self.region, transport=AWSCRTHTTPClient(), aws_access_key_id=c.access_key,
            aws_secret_access_key=c.secret_key, aws_session_token=c.token)
        self._client = AsyncTranscribeStreamingClient(config=config)
        await self._client.__aenter__()
        self._stream = await self._client.start_stream_transcription(
            media_sample_rate_hertz=SAMPLE_RATE, media_encoding=MediaEncoding.PCM,
            identify_multiple_languages=True, language_options="en-US,es-US")
        self._reader = asyncio.create_task(self._read())

    async def _read(self) -> None:
        try:
            _, output = await self._stream.await_output()
            async for event in output:
                transcript = getattr(event.value, "transcript", None)
                for r in (transcript.results or []) if transcript else []:
                    text = r.alternatives[0].transcript if r.alternatives else ""
                    if text:
                        await self._queue.put((r.is_partial, text, (r.language_code or "")[:2] or None))
            await self._queue.put(None)
        except Exception as e:  # hand it to events(), which raises it in the call
            await self._queue.put(e)

    async def send(self, mulaw: bytes) -> None:
        from aws_sdk_transcribe_streaming.models import AudioEvent, AudioStreamAudioEvent
        # Transcribe refuses mu-law when it also has to identify the language, so send 16-bit PCM.
        await self._stream.input_stream.send(AudioStreamAudioEvent(
            value=AudioEvent(audio_chunk=audioop.ulaw2lin(mulaw, 2))))

    async def events(self) -> AsyncIterator[STTEvent]:
        speaking, final, lang = False, [], None
        while True:
            try:
                item = await asyncio.wait_for(self._queue.get(), END_OF_TURN if final else None)
            except TimeoutError:
                yield STTEvent("utterance", " ".join(final), lang)
                speaking, final, lang = False, [], None
                continue
            if isinstance(item, Exception):
                raise item
            if item is None:
                return
            partial, text, code = item
            if not speaking:
                speaking = True
                yield STTEvent("speech_started")
            if not partial:
                final.append(text)
                lang = code or lang

    async def close(self) -> None:
        if self._reader:
            self._reader.cancel()
        self._queue.put_nowait(None)  # let events() finish
        with contextlib.suppress(Exception):
            await self._stream.input_stream.close()
        with contextlib.suppress(Exception):
            await self._client.__aexit__(None, None, None)
