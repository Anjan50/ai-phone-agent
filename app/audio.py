"""Two-channel call recorder: caller on the left, agent on the right."""
import io
import time
import wave

import audioop

from .providers.base import SAMPLE_RATE

SILENCE = b"\xff"


class Recorder:
    def __init__(self, clock=time.monotonic):
        self._clock, self._start = clock, clock()
        self._in, self._out = bytearray(), bytearray()

    def _now(self) -> int:
        return int((self._clock() - self._start) * SAMPLE_RATE)

    def caller(self, mulaw: bytes) -> None:
        # Packets arrive in real time; fill only genuine gaps (over 200 ms), not jitter.
        gap = self._now() - len(mulaw) - len(self._in)
        if gap > SAMPLE_RATE // 5:
            self._in += SILENCE * gap
        self._in += mulaw

    def agent(self, mulaw: bytes) -> None:
        # We send faster than real time; the phone plays it back to back.
        gap = self._now() - len(self._out)
        if gap > 0:
            self._out += SILENCE * gap
        self._out += mulaw

    def agent_cut(self) -> None:
        """Queued agent audio was dropped: forget what was never played."""
        del self._out[self._now():]

    def playback_left(self) -> float:
        """Seconds of agent audio still to be played."""
        return max(0, len(self._out) - self._now()) / SAMPLE_RATE

    def seconds(self) -> float:
        return self._clock() - self._start

    def wav(self, previous: bytes | None = None) -> bytes:
        """The recording so far, appended to an earlier segment of the same call if given."""
        self.agent_cut()
        n = max(len(self._in), len(self._out))
        left, right = (audioop.ulaw2lin(bytes(ch).ljust(n, SILENCE), 2) for ch in (self._in, self._out))
        frames = audioop.add(audioop.tostereo(left, 2, 1, 0), audioop.tostereo(right, 2, 0, 1), 2)
        if previous:
            with wave.open(io.BytesIO(previous)) as w:
                frames = w.readframes(w.getnframes()) + frames
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SAMPLE_RATE)
            w.writeframes(frames)
        return buf.getvalue()
