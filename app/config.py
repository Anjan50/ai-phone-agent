from functools import lru_cache
from pathlib import Path

import yaml
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    public_base_url: str = "http://localhost:8000"
    owner_app_url: str = "http://localhost:3100"
    secret_key: str = ""
    admin_password: str = ""
    database_url: str = "sqlite:///data/app.db"
    cookie_secure: bool = True

    llm_provider: str = "bedrock"
    llm_model: str = "global.anthropic.claude-opus-5-6"
    llm_effort: str = "low"
    aws_region: str = "us-east-1"
    anthropic_api_key: str = ""
    openai_api_key: str = ""
    ollama_url: str = "http://127.0.0.1:11434"

    stt_provider: str = "deepgram"
    deepgram_api_key: str = ""

    tts_provider: str = "polly"
    polly_engine: str = "neural"
    polly_voice_en: str = "Joanna"
    polly_voice_es: str = "Lupe"
    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = ""
    elevenlabs_model: str = "eleven_flash_v2_5"

    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    sms_provider: str = "log"

    recording_store: str = "data/recordings"

    max_call_seconds: float = 300
    wrap_up_seconds: float = 45
    idle_prompt_seconds: float = 10
    filler_seconds: float = 2.5
    llm_timeout_seconds: float = 15
    repeat_flag_calls: int = 4
    repeat_limit_calls: int = 8

    @property
    def ws_base_url(self) -> str:
        return self.public_base_url.replace("http", "ws", 1)


@lru_cache
def get_settings() -> Settings:
    return Settings()


@lru_cache
def get_rates() -> dict:
    return yaml.safe_load((ROOT / "config" / "rates.yaml").read_text(encoding="utf-8"))
