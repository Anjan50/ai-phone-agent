"""The seams. Everything else in the app talks only to these, so any provider can be swapped.

Audio everywhere is telephone audio: G.711 mu-law, 8 kHz, mono.
"""
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

SAMPLE_RATE = 8000


# ---- Speech to text ----
@dataclass
class STTEvent:
    kind: Literal["speech_started", "utterance"]
    text: str = ""  # empty utterance: it was noise after all
    language: str | None = None  # "en" / "es" / None if unknown


class STTSession(Protocol):
    async def start(self) -> None: ...
    async def send(self, mulaw: bytes) -> None: ...
    def events(self) -> AsyncIterator[STTEvent]: ...
    async def close(self) -> None: ...


# ---- Text to speech ----
class TTS(Protocol):
    name: str
    multilingual: bool  # can one voice_id speak both languages?
    def stream(self, text: str, language: str, voice_id: str = "") -> AsyncIterator[bytes]: ...


# ---- LLM ----
@dataclass
class ToolCall:
    id: str
    name: str
    input: Any


@dataclass
class ToolResult:
    id: str
    content: str
    is_error: bool = False


@dataclass
class Usage:
    input: int = 0
    output: int = 0
    cache_read: int = 0
    cache_write: int = 0

    def __iadd__(self, o: "Usage") -> "Usage":
        self.input += o.input
        self.output += o.output
        self.cache_read += o.cache_read
        self.cache_write += o.cache_write
        return self


@dataclass
class Msg:
    """Provider-neutral history entry. `raw` is the provider's own copy of an assistant turn,
    replayed untouched (Claude needs its thinking blocks back exactly as sent)."""
    role: Literal["user", "assistant", "tool"]
    text: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)
    tool_results: list[ToolResult] = field(default_factory=list)
    raw: Any = None


@dataclass
class TextDelta:
    text: str


@dataclass
class TurnDone:
    message: Msg
    usage: Usage
    stop: Literal["end", "tools", "refusal", "truncated"]


class LLM(Protocol):
    model: str
    def stream(self, system: str, context: str, messages: list[Msg],
               tools: list[dict]) -> AsyncIterator[TextDelta | TurnDone]: ...
    async def complete(self, system: str, prompt: str) -> tuple[str, Usage]: ...


class LLMError(Exception):
    """The model could not produce a usable turn."""


# ---- Telephony ----
@dataclass
class MediaEvent:
    kind: Literal["audio", "mark", "stop"]
    audio: bytes = b""
    mark: str = ""


class MediaTransport(Protocol):
    """The live audio leg of one call."""
    def events(self) -> AsyncIterator[MediaEvent]: ...
    async def send_audio(self, mulaw: bytes) -> None: ...
    async def send_mark(self, name: str) -> None: ...
    async def clear(self) -> None: ...  # drop audio queued but not yet played
    async def close(self) -> None: ...


class SMS(Protocol):
    async def send(self, to: str, from_: str, body: str) -> str: ...  # returns a short status


class RecordingStore(Protocol):
    def save(self, key: str, wav: bytes) -> str: ...  # returns the recording_url to store
    def load(self, url: str) -> bytes: ...
    def delete(self, url: str) -> None: ...
