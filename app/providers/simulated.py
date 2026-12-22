"""A pretend phone line and typed speech, for the browser simulator, the demo and the tests."""
import asyncio
import time
from collections.abc import AsyncIterator, Callable

from .base import SAMPLE_RATE, MediaEvent, STTEvent


class SimMedia:
    """Behaves like Twilio: buffers audio, plays it in real time, echoes marks when reached."""

    def __init__(self, listener: Callable | None = None):
        self._listener = listener  # hears what a caller would: audio bytes, and {"clear"} when it stops
        self._events: asyncio.Queue[MediaEvent] = asyncio.Queue()
        self._play_until = 0.0
        self._marks: list[tuple[str, asyncio.TimerHandle]] = []
        self.cleared = 0
        self.closed = False

    async def events(self) -> AsyncIterator[MediaEvent]:
        while True:
            ev = await self._events.get()
            yield ev
            if ev.kind == "stop":
                return

    async def send_audio(self, mulaw: bytes) -> None:
        self._play_until = max(self._play_until, time.monotonic()) + len(mulaw) / SAMPLE_RATE
        if self._listener:
            self._listener(bytes(mulaw))

    async def send_mark(self, name: str) -> None:
        delay = max(0, self._play_until - time.monotonic())
        self._marks.append((name, asyncio.get_running_loop().call_later(delay, self._mark, name)))

    def _mark(self, name: str) -> None:
        self._events.put_nowait(MediaEvent("mark", mark=name))

    async def clear(self) -> None:
        self.cleared += 1
        if self._listener:
            self._listener({"clear": True})
        self._play_until = 0.0
        for name, timer in self._marks:  # Twilio returns outstanding marks on clear
            if not timer.cancelled() and timer.when() > asyncio.get_running_loop().time():
                timer.cancel()
                self._mark(name)
        self._marks.clear()

    async def close(self) -> None:
        self.closed = True

    def caller_audio(self, mulaw: bytes) -> None:
        self._events.put_nowait(MediaEvent("audio", audio=mulaw))

    def hang_up(self) -> None:
        self._events.put_nowait(MediaEvent("stop"))


class TypedSTT:
    """Text goes in where speech recognition would come out."""
    ES = {"hola", "quiero", "gracias", "sí", "para", "reserva", "una", "por", "favor", "noche", "habitación",
          "buenas", "qué", "cuánto", "tienen", "mañana", "personas", "está", "bien", "es", "el", "la", "las", "los", "de", "del", "nombre", "mi", "me",
          "hoy", "noches", "mesa", "adiós", "correcto", "eso", "todo", "necesito", "a", "dos", "tres", "cuatro"}
    EN = {"the", "a", "an", "i", "i'm", "i'd", "is", "it", "it's", "you", "do", "can", "for", "and", "my", "hi", "hello", "yes",
          "yeah", "please", "thanks", "thank", "what", "how", "have", "need", "want", "room", "table", "night", "nights",
          "people", "of", "to", "at", "on", "in", "that", "that's", "right", "bye", "goodbye", "nothing", "name", "under",
          "tomorrow", "tonight", "are", "your", "two", "three", "four", "book", "talk", "someone", "correct", "with"}

    def __init__(self):
        self._q: asyncio.Queue[STTEvent | Exception | None] = asyncio.Queue()

    async def start(self) -> None: ...
    async def send(self, mulaw: bytes) -> None: ...

    async def events(self) -> AsyncIterator[STTEvent]:
        while (ev := await self._q.get()) is not None:
            if isinstance(ev, Exception):
                raise ev
            yield ev

    async def close(self) -> None:
        self._q.put_nowait(None)

    def start_speaking(self) -> None:
        self._q.put_nowait(STTEvent("speech_started"))

    def say(self, text: str, language: str | None = None) -> None:
        words = {w.strip("¿?¡!.,") for w in text.lower().split()}
        es, en = len(words & self.ES) + 3 * ("¿" in text or "¡" in text), len(words & self.EN)
        guess = "es" if es > en else "en" if en > es else None  # a name or number tells us nothing
        self.start_speaking()
        self._q.put_nowait(STTEvent("utterance", text, language or guess))

    def noise(self) -> None:
        self.start_speaking()
        self._q.put_nowait(STTEvent("utterance", ""))

    def break_down(self) -> None:
        self._q.put_nowait(RuntimeError("speech recognition went away"))
