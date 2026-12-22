"""Each vendor adapter against a fake server speaking that vendor's documented format."""
import asyncio
import io
import json

import anthropic
import httpx
import httpx2
import openai
import pytest
import websockets

from app.agent.tools import tool_specs
from app.config import Settings
from app.providers import factory
from app.providers.base import LLMError, Msg, TextDelta, ToolResult, TurnDone
from app.providers.llm_claude import ClaudeLLM
from app.providers.llm_openai import OpenAILLM
from app.providers.recordings import S3Recordings
from app.providers.stt_deepgram import DeepgramSTT
from app.providers.stt_transcribe import TranscribeSTT
from app.providers.telephony_twilio import TwilioTelephony
from app.providers.tts import ElevenLabsTTS, PollyTTS


def sse(*events, named=True):
    return "".join((f"event: {e['type']}\n" if named else "") + f"data: {json.dumps(e)}\n\n" for e in events)


CLAUDE = [
    {"type": "message_start", "message": {"id": "m", "type": "message", "role": "assistant", "model": "claude-opus-5-6",
     "content": [], "stop_reason": None, "stop_sequence": None,
     "usage": {"input_tokens": 50, "output_tokens": 1, "cache_read_input_tokens": 900, "cache_creation_input_tokens": 10}}},
    {"type": "content_block_start", "index": 0, "content_block": {"type": "thinking", "thinking": "", "signature": ""}},
    {"type": "content_block_delta", "index": 0, "delta": {"type": "signature_delta", "signature": "sig123"}},
    {"type": "content_block_stop", "index": 0},
    {"type": "content_block_start", "index": 1, "content_block": {"type": "text", "text": ""}},
    {"type": "content_block_delta", "index": 1, "delta": {"type": "text_delta", "text": "Let me check."}},
    {"type": "content_block_stop", "index": 1},
    {"type": "content_block_start", "index": 2, "content_block": {"type": "tool_use", "id": "tu1", "name": "take_message", "input": {}}},
    {"type": "content_block_delta", "index": 2, "delta": {"type": "input_json_delta", "partial_json": "{\"name\": \"Bo\""}},
    {"type": "content_block_delta", "index": 2, "delta": {"type": "input_json_delta", "partial_json": ", \"message\": \"hi\"}"}},
    {"type": "content_block_stop", "index": 2},
    {"type": "message_delta", "delta": {"stop_reason": "tool_use", "stop_sequence": None}, "usage": {"output_tokens": 30}},
    {"type": "message_stop"}]


def claude(handler):
    http = anthropic.DefaultAsyncHttpxClient(transport=httpx2.MockTransport(handler))
    return ClaudeLLM(anthropic.AsyncAnthropic(api_key="k", http_client=http, max_retries=0), "claude-opus-5-6", "low")


async def collect(agen):
    return [x async for x in agen]


async def test_claude_streams_and_replays_thinking_untouched():
    bodies = []

    def handler(req):
        bodies.append(json.loads(req.content))
        return httpx2.Response(200, headers={"content-type": "text/event-stream"}, text=sse(*CLAUDE))
    llm = claude(handler)
    text, done = await collect(llm.stream("SYSTEM", "CONTEXT", [Msg("user", "hi")], tool_specs()))
    assert text == TextDelta("Let me check.") and isinstance(done, TurnDone) and done.stop == "tools"
    assert done.message.tool_calls[0].input == {"name": "Bo", "message": "hi"}
    assert (done.usage.input, done.usage.output, done.usage.cache_read, done.usage.cache_write) == (50, 30, 900, 10)
    history = [Msg("user", "hi"), done.message, Msg("tool", tool_results=[ToolResult("tu1", "Saved")])]
    await collect(llm.stream("SYSTEM", "CONTEXT", history, tool_specs()))
    first, second = bodies
    assert first["output_config"] == {"effort": "low"} and first["system"][0]["cache_control"]
    assert "tool_choice" not in first and "temperature" not in first and all(t["eager_input_streaming"] for t in first["tools"])
    replay = second["messages"][1]["content"]
    assert [b["type"] for b in replay] == ["thinking", "text", "tool_use"] and replay[0]["signature"] == "sig123"
    result = second["messages"][2]["content"][0]
    assert result["tool_use_id"] == "tu1" and result["cache_control"]
    assert "cache_control" not in second["messages"][0]["content"][0]


async def test_claude_errors_become_llm_errors():
    llm = claude(lambda r: httpx2.Response(529, json={"type": "error", "error": {"type": "overloaded_error", "message": "busy"}}))
    with pytest.raises(LLMError):
        await collect(llm.stream("s", "c", [Msg("user", "hi")], []))
    with pytest.raises(LLMError):
        await llm.complete("s", "p")


async def test_bedrock_uses_the_same_adapter():
    s = Settings(_env_file=None)
    llm = factory.make_llm(s)
    assert isinstance(llm.client, anthropic.AsyncAnthropicBedrock) and llm.model == "global.anthropic.claude-opus-5-6"


async def test_openai_stream():
    def chunk(delta, finish=None, usage=None):
        return {"id": "c", "object": "chat.completion.chunk", "created": 1, "model": "m", "usage": usage,
                "choices": [] if usage else [{"index": 0, "delta": delta, "finish_reason": finish}]}

    def call(**kw):
        return {"tool_calls": [{"index": 0, **kw}]}
    bodies = []

    def handler(req):
        bodies.append(json.loads(req.content))
        return httpx2.Response(200, headers={"content-type": "text/event-stream"}, text=sse(
            {"type": "x", **chunk({"content": "Hi. "})},
            {"type": "x", **chunk(call(id="t1", type="function", function={"name": "end_call", "arguments": "{"}))},
            {"type": "x", **chunk(call(function={"arguments": "}"}))}, {"type": "x", **chunk({}, "tool_calls")},
            {"type": "x", **chunk({}, usage={"prompt_tokens": 100, "completion_tokens": 5, "total_tokens": 105,
                                             "prompt_tokens_details": {"cached_tokens": 60}})}, named=False) + "data: [DONE]\n\n")
    http = openai.DefaultAsyncHttpxClient(transport=httpx2.MockTransport(handler))
    llm = OpenAILLM(openai.AsyncOpenAI(api_key="k", http_client=http), "some-model")
    text, done = await collect(llm.stream("s", "c", [Msg("user", "bye")], tool_specs()))
    assert text.text == "Hi. " and done.stop == "tools" and done.message.tool_calls[0].name == "end_call"
    assert (done.usage.input, done.usage.cache_read, done.usage.output) == (40, 60, 5)
    await collect(llm.stream("s", "c", [Msg("user", "bye"), done.message, Msg("tool", tool_results=[ToolResult("t1", "ok")])], tool_specs()))
    assert [m["role"] for m in bodies[1]["messages"]] == ["system", "user", "assistant", "tool"]


async def test_deepgram():
    got = {}

    async def server(ws):
        got.update(path=ws.request.path, auth=ws.request.headers["Authorization"], audio=await ws.recv())
        for event, text, langs in [("Update", "I", []), ("StartOfTurn", "I", ["en"]), ("EagerEndOfTurn", "I want", ["en"]),
                                   ("EndOfTurn", "Quiero una mesa", ["es", "en"]), ("StartOfTurn", "", []), ("EndOfTurn", "", [])]:
            await ws.send(json.dumps({"type": "TurnInfo", "event": event, "transcript": text, "languages": langs}))
    async with websockets.serve(server, "127.0.0.1", 0) as srv:
        port = srv.sockets[0].getsockname()[1]
        stt = DeepgramSTT("KEY", ["Casa Verde"], f"ws://127.0.0.1:{port}/v2/listen")
        await stt.start()
        for _ in range(4):
            await stt.send(b"\xff" * 160)
        events = [(e.kind, e.text, e.language) for e in await collect(stt.events())]
        await stt.close()
    assert events == [("speech_started", "", None), ("utterance", "Quiero una mesa", "es"),
                      ("speech_started", "", None), ("utterance", "", None)]
    assert len(got["audio"]) == 640 and got["auth"] == "Token KEY"
    for part in ("model=flux-general-multi", "encoding=mulaw", "sample_rate=8000", "language_hint=en", "language_hint=es", "keyterm=Casa+Verde"):
        assert part in got["path"]


async def test_transcribe_groups_results_into_turns():
    stt = TranscribeSTT("us-east-1")
    for item in [(True, "I'd", None), (False, "I'd like a room.", "en"), (False, "For Friday.", "en")]:
        stt._queue.put_nowait(item)
    ev = stt.events()
    assert (await anext(ev)).kind == "speech_started"
    u = await anext(ev)
    assert (u.text, u.language) == ("I'd like a room. For Friday.", "en")


async def test_transcribe_sends_pcm_and_never_hangs(monkeypatch):
    """Transcribe rejects mu-law together with language identification (seen live)."""
    from types import SimpleNamespace as NS

    from app.providers import stt_transcribe
    stt, sent = TranscribeSTT("r"), []

    async def send(e):
        sent.append(e.value.audio_chunk)
    stt._stream = NS(input_stream=NS(send=send))
    await stt.send(b"\xff" * 160)
    assert sent == [b"\x00\x00" * 160]

    async def stuck():
        await asyncio.sleep(60)
    monkeypatch.setattr(stt_transcribe, "START_TIMEOUT", 0.01)
    stt._start = stuck
    with pytest.raises(TimeoutError):
        await stt.start()


async def test_elevenlabs():
    def handler(req):
        assert req.url.params["output_format"] == "ulaw_8000" and "/voice9/stream" in str(req.url)
        assert json.loads(req.content) == {"text": "Hola", "model_id": "m", "language_code": "es"}
        return httpx.Response(200, content=b"\x7f" * 500) if req.headers["xi-api-key"] == "k" else httpx.Response(401)
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    assert b"".join(await collect(ElevenLabsTTS("k", "voice9", "m", http).stream("Hola", "es"))) == b"\x7f" * 500
    with pytest.raises(RuntimeError, match="401"):
        await collect(ElevenLabsTTS("bad", "voice9", "m", http).stream("Hola", "es"))


async def test_polly_converts_to_phone_audio():
    class OddReads(io.BytesIO):
        def read(self, n=-1):
            return super().read(333)  # odd sizes, so samples straddle reads

    class Client:
        def synthesize_speech(self, **kw):
            assert (kw["VoiceId"], kw["OutputFormat"], kw["SampleRate"], kw["Engine"]) == ("Lupe", "pcm", "8000", "neural")
            return {"AudioStream": OddReads(b"\x00\x00" * 1000)}
    out = b"".join(await collect(PollyTTS("r", {"en": "Joanna", "es": "Lupe"}, Client()).stream("Hola", "es")))
    assert len(out) == 1000 and set(out) == {0xFF}


def test_s3_recordings_are_encrypted_and_readable():
    saved = {}

    class S3:
        def put_object(self, **kw):
            assert kw["ServerSideEncryption"]
            saved[kw["Bucket"], kw["Key"]] = kw["Body"]

        def get_object(self, Bucket, Key):
            return {"Body": io.BytesIO(saved[Bucket, Key])}
    r = S3Recordings("s3://bkt/calls", "r", S3())
    url = r.save("abc", b"wav")
    assert url == "s3://bkt/calls/abc.wav" and r.load(url) == b"wav"


def test_no_token_means_no_webhook_is_trusted():
    assert not TwilioTelephony("", "", "https://x", "wss://x").is_authentic("/twilio/voice", {}, "")
