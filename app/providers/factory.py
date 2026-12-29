"""Builds providers from settings. The only place that knows which vendors exist."""
from ..config import Settings
from .base import LLM, SMS, STTSession, TTS, RecordingStore


class ConfigError(Exception):
    pass


def _need(value: str, name: str) -> str:
    if not value:
        raise ConfigError(f"{name} is not set")
    return value


def make_llm(s: Settings) -> LLM:
    if s.llm_provider == "practice":
        from .llm_practice import PracticeLLM
        return PracticeLLM()
    model = _need(s.llm_model, "LLM_MODEL")
    if s.llm_provider == "ollama":  # free, on this computer
        from openai import AsyncOpenAI
        from .llm_openai import OpenAILLM
        llm = OpenAILLM(AsyncOpenAI(base_url=f"{s.ollama_url}/v1", api_key="local", max_retries=0, timeout=60),
                         model, extra={"reasoning_effort": "none", "temperature": 0.1})
        llm.needs_read_back = True
        return llm
    if s.llm_provider == "openai":
        from openai import AsyncOpenAI
        from .llm_openai import OpenAILLM
        return OpenAILLM(AsyncOpenAI(api_key=_need(s.openai_api_key, "OPENAI_API_KEY"),
                                     max_retries=1, timeout=30), model)
    from .llm_claude import ClaudeLLM, bedrock_client, direct_client
    if s.llm_provider == "bedrock":
        return ClaudeLLM(bedrock_client(s.aws_region), model, s.llm_effort)
    if s.llm_provider == "anthropic":
        return ClaudeLLM(direct_client(s.anthropic_api_key), model, s.llm_effort)
    raise ConfigError(f"unknown LLM_PROVIDER {s.llm_provider!r}")


def make_stt(s: Settings, keyterms: list[str]) -> STTSession:
    """One session per call."""
    if s.stt_provider == "deepgram":
        from .stt_deepgram import DeepgramSTT
        return DeepgramSTT(_need(s.deepgram_api_key, "DEEPGRAM_API_KEY"), keyterms)
    if s.stt_provider == "transcribe":
        from .stt_transcribe import TranscribeSTT
        return TranscribeSTT(s.aws_region)
    if s.stt_provider == "whisper":
        from .local_speech import WhisperSTT
        return WhisperSTT(keyterms)
    raise ConfigError(f"unknown STT_PROVIDER {s.stt_provider!r}")


def make_tts(s: Settings, provider: str = "") -> TTS:
    from .tts import ElevenLabsTTS, PollyTTS
    provider = provider or s.tts_provider
    if provider == "elevenlabs":
        return ElevenLabsTTS(_need(s.elevenlabs_api_key, "ELEVENLABS_API_KEY"),
                             _need(s.elevenlabs_voice_id, "ELEVENLABS_VOICE_ID"), s.elevenlabs_model)
    if provider == "polly":
        return PollyTTS(s.aws_region, {"en": s.polly_voice_en, "es": s.polly_voice_es}, engine=s.polly_engine)
    if provider == "piper":
        from .local_speech import PiperTTS
        return PiperTTS()
    if provider == "windows":
        from .local_speech import WindowsTTS
        return WindowsTTS()
    raise ConfigError(f"unknown TTS_PROVIDER {provider!r}")


def make_telephony(s: Settings):
    from .telephony_twilio import TwilioTelephony
    return TwilioTelephony(s.twilio_account_sid, s.twilio_auth_token, s.public_base_url, s.ws_base_url)


def make_sms(s: Settings) -> SMS:
    from .telephony_twilio import LogSMS
    if s.sms_provider == "twilio":
        _need(s.twilio_account_sid, "TWILIO_ACCOUNT_SID")
        _need(s.twilio_auth_token, "TWILIO_AUTH_TOKEN")
        return make_telephony(s)
    return LogSMS()


def make_recordings(s: Settings) -> RecordingStore:
    from .recordings import LocalRecordings, S3Recordings
    if s.recording_store.startswith("s3://"):
        return S3Recordings(s.recording_store, s.aws_region)
    return LocalRecordings(s.recording_store)
