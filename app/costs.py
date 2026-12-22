"""Running cost estimate for one call. Rates live in config/rates.yaml."""
from dataclasses import dataclass, field

from .providers.base import Usage


@dataclass
class CostMeter:
    rates: dict
    model: str
    stt: str
    tts: str
    usage: Usage = field(default_factory=Usage)
    tts_chars: int = 0
    sms: int = 0

    def breakdown(self, seconds: float, phone: bool = True) -> dict:
        r = next(x for x in self.rates["llm_per_million_tokens"] if x["match"] in self.model)
        u, minutes = self.usage, seconds / 60
        items = {
            "llm": (u.input * r["input"] + u.output * r["output"] + u.cache_read * r["cache_read"]
                    + u.cache_write * r["cache_write"]) / 1e6,
            "stt": minutes * self.rates["stt_per_minute"].get(self.stt, 0) if phone else 0,  # typed, not heard
            "tts": self.tts_chars * self.rates["tts_per_million_chars"].get(self.tts, 0) / 1e6,
            "phone": minutes * self.rates["telephony_per_minute"]["twilio"] if phone else 0,
            "sms": self.sms * self.rates["sms_each"] if phone else 0,
        }
        return {k: round(v, 5) for k, v in items.items()}


def add_costs(a: dict, b: dict) -> dict:
    return {k: round(a.get(k, 0) + b.get(k, 0), 5) for k in {**a, **b}}
