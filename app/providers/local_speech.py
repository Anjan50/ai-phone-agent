"""Speech on this computer, free and offline: Whisper hears, Piper speaks.

Meant for trying the assistant without any paid account. `python -m app.cli local` fetches the models.
Install with: pip install -r requirements-local.txt
"""
import asyncio
import base64
import subprocess
import threading
from collections.abc import AsyncIterator
from functools import lru_cache
from pathlib import Path

import audioop

from ..config import ROOT
from .base import SAMPLE_RATE, STTEvent

MODELS = ROOT / "data" / "models"
WHISPER = MODELS / "whisper-small"
VOICES = {"en": "en_US-lessac-medium", "es": "es_MX-claude-high"}

RATE = 16000
CHUNK = 512              # samples per voice-detector step
CHECK_EVERY = RATE // 10  # look for speech every 100 ms
END_OF_TURN = 0.6        # seconds of quiet that end a turn
PRE_ROLL = int(0.5 * RATE)
MAX_TURN = 25 * RATE     # Whisper hears at most 30 s at once


def _missing(path: Path) -> RuntimeError:
    return RuntimeError(f"{path.name} is not downloaded; run: python -m app.cli local")


def whisper_folder() -> Path | None:
    """Our own copy, or one another program on this computer already fetched. Never downloads."""
    if (WHISPER / "model.bin").exists():
        return WHISPER
    try:
        from faster_whisper import download_model
        found = Path(download_model("small", local_files_only=True))
        return found if (found / "model.bin").exists() else None
    except Exception:  # speech isn't installed, or there is no copy
        return None


def has_piper() -> bool:
    return all((MODELS / f"{v}.onnx").exists() for v in VOICES.values())


class Whisper:
    def __init__(self):
        if not (folder := whisper_folder()):
            raise _missing(WHISPER)
        from faster_whisper import WhisperModel
        self._model = WhisperModel(str(folder), device="cpu", compute_type="int8", cpu_threads=6)

    def hear(self, audio, hint: str | None, names: list[str]) -> tuple[str, str | None]:
        """(text, "en" or "es"). Text is "" when it was noise."""
        lang = hint or "en"
        if len(audio) > RATE or not hint:  # too short to tell: assume the caller kept their language
            odds = dict(self._model.detect_language(audio)[2])
            lang = "es" if odds.get("es", 0) > odds.get("en", 0) else "en"
        segments, _ = self._model.transcribe(audio, language=lang, beam_size=1, without_timestamps=True,
                                             condition_on_previous_text=False, hotwords=" ".join(names) or None)
        text = " ".join(s.text.strip() for s in segments if not (s.no_speech_prob > 0.6 and s.avg_logprob < -0.8))
        return (text if any(ch.isalnum() for ch in text) else ""), lang


whisper = lru_cache(maxsize=1)(Whisper)  # loaded once, shared by all calls


class WhisperSTT:
    def __init__(self, names: list[str], engine=None):
        self._names, self._engine = names, engine
        self._events: asyncio.Queue[STTEvent | Exception | None] = asyncio.Queue()
        self._turns: asyncio.Queue = asyncio.Queue()
        self._pcm, self._unchecked, self._quiet, self._hits = bytearray(), 0, 0, 0
        self._speaking, self._resample, self._lang, self._worker = False, None, None, None

    async def start(self) -> None:
        from faster_whisper.vad import get_vad_model
        self._vad = get_vad_model()
        self._engine = self._engine or await asyncio.to_thread(whisper)
        self._worker = asyncio.create_task(self._transcribe())

    def _is_speech(self) -> bool:
        import numpy as np
        window = np.frombuffer(bytes(self._pcm[-2 * 24 * CHUNK:]), np.int16).astype(np.float32) / 32768
        window = window[len(window) % CHUNK:]
        return len(window) >= 4 * CHUNK and float(self._vad(window).reshape(-1)[-4:].max()) > 0.5

    async def send(self, mulaw: bytes) -> None:
        pcm, self._resample = audioop.ratecv(audioop.ulaw2lin(mulaw, 2), 2, 1, SAMPLE_RATE, RATE, self._resample)
        self._pcm += pcm
        self._unchecked += len(pcm) // 2
        if self._unchecked < CHECK_EVERY:
            return
        self._unchecked -= CHECK_EVERY
        if self._is_speech():
            self._hits, self._quiet = self._hits + 1, 0
        else:
            self._hits, self._quiet = 0, self._quiet + CHECK_EVERY
        if not self._speaking:
            if self._hits >= 2:  # 200 ms: a click is not a word
                self._speaking = True
                self._events.put_nowait(STTEvent("speech_started"))
            else:
                del self._pcm[:-2 * PRE_ROLL - 2 * CHECK_EVERY]
        elif self._quiet >= END_OF_TURN * RATE or len(self._pcm) >= 2 * MAX_TURN:
            self._speaking, self._hits = False, 0
            self._turns.put_nowait(bytes(self._pcm))
            self._pcm.clear()

    async def _transcribe(self) -> None:
        import numpy as np
        try:
            while True:
                audio = np.frombuffer(await self._turns.get(), np.int16).astype(np.float32) / 32768
                text, lang = await asyncio.to_thread(self._engine.hear, audio, self._lang, self._names)
                if text:
                    self._lang = lang
                self._events.put_nowait(STTEvent("utterance", text, lang if text else None))
        except Exception as e:  # events() raises it inside the call
            self._events.put_nowait(e)

    async def events(self) -> AsyncIterator[STTEvent]:
        while (ev := await self._events.get()) is not None:
            if isinstance(ev, Exception):
                raise ev
            yield ev

    async def close(self) -> None:
        if self._worker:
            self._worker.cancel()
        self._events.put_nowait(None)


def _to_phone(pcm: bytes, rate: int) -> bytes:
    """16-bit audio at any rate to phone audio, filtered first so high sounds don't turn into hiss."""
    import numpy as np
    x = np.frombuffer(pcm, np.int16).astype(np.float32)
    if rate > SAMPLE_RATE:
        n = np.arange(-32, 33)
        cut = 2 * 3600 / rate
        taps = cut * np.sinc(cut * n) * np.hamming(len(n))
        x = np.convolve(x, taps / taps.sum(), "same")
    pcm, _ = audioop.ratecv(np.clip(x, -32768, 32767).astype(np.int16).tobytes(), 2, 1, rate, SAMPLE_RATE, None)
    return audioop.lin2ulaw(pcm, 2)


class PiperTTS:
    name = "piper"
    multilingual = False

    def __init__(self, load=None):
        self._voices, self._load = {}, load or self._from_disk

    @staticmethod
    def _from_disk(language: str):
        path = MODELS / f"{VOICES[language]}.onnx"
        if not path.exists():
            raise _missing(path)
        from piper_tts import PiperVoice
        return PiperVoice.load(path)

    def voice(self, language: str):
        if language not in self._voices:
            self._voices[language] = self._load(language)
        return self._voices[language]

    async def stream(self, text: str, language: str, voice_id: str = "") -> AsyncIterator[bytes]:
        voice = await asyncio.to_thread(self.voice, language)
        chunks = iter(voice.synthesize(text))
        while (c := await asyncio.to_thread(next, chunks, None)) is not None:
            yield await asyncio.to_thread(_to_phone, c.audio_int16_bytes, c.sample_rate)


class WindowsTTS:
    """The voice that comes with Windows: nothing to download, but plainer than Piper, and English only."""
    name = "windows"
    multilingual = False
    RATE = 22050
    # One helper process, kept open: starting PowerShell for each sentence would add a second of silence.
    SCRIPT = """
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$female = $voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'en-US' -and $_.VoiceInfo.Gender -eq 'Female' } | Select-Object -First 1
if ($female) { $voice.SelectVoice($female.VoiceInfo.Name) }
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, 'Sixteen', 'Mono')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $out = New-Object System.IO.MemoryStream
  $voice.SetOutputToAudioStream($out, $format)
  $voice.Speak([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)))
  $voice.SetOutputToNull()
  [Console]::Out.WriteLine([Convert]::ToBase64String($out.ToArray()))
}
"""

    def __init__(self):
        self._process, self._lock = None, threading.Lock()

    def _speak(self, text: str) -> bytes:
        with self._lock:
            if not self._process or self._process.poll() is not None:
                code = base64.b64encode(self.SCRIPT.encode("utf-16-le")).decode()
                self._process = subprocess.Popen(
                    ["powershell", "-NoProfile", "-NonInteractive", "-EncodedCommand", code], text=True,
                    stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            self._process.stdin.write(base64.b64encode(text.encode()).decode() + "\n")
            self._process.stdin.flush()
            if not (answer := self._process.stdout.readline().strip()):
                raise RuntimeError("the Windows voice didn't answer")
            return base64.b64decode(answer)

    async def stream(self, text: str, language: str, voice_id: str = "") -> AsyncIterator[bytes]:
        pcm = await asyncio.to_thread(self._speak, text)
        yield await asyncio.to_thread(_to_phone, pcm, self.RATE)

    def warm_up(self) -> None:
        self._speak("Ready")


def warm_up(tts: PiperTTS | WindowsTTS) -> None:
    whisper()
    if isinstance(tts, WindowsTTS):
        return tts.warm_up()
    for language in VOICES:
        tts.voice(language)
