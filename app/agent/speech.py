"""Turns streamed model text into sentences, so speech starts before the reply is finished."""
import re

_END = re.compile(r"(?<=[.!?…])[\"'”)]*\s+|\n+")
_ABBREVIATION = re.compile(r"(?:\b(?:[ap]\.m|Mr|Mrs|Ms|Dr|St|Ave|No|Sr|Sra|Srta|Ud|Uds)|\b[A-Z])\.$")


class Sentences:
    def __init__(self):
        self._buf = ""

    def feed(self, text: str) -> list[str]:
        self._buf += text
        out, start = [], 0
        for m in _END.finditer(self._buf):
            piece = self._buf[start:m.start()]
            if _ABBREVIATION.search(piece):
                continue
            out.append(piece)
            start = m.end()
        self._buf = self._buf[start:]
        return [s for s in map(clean, out) if s]

    def flush(self) -> str:
        rest, self._buf = clean(self._buf), ""
        return rest


def clean(text: str) -> str:
    """Drop anything that would be read aloud literally."""
    return re.sub(r"\s+", " ", re.sub(r"[*_#`]|\[[^\]]*\]", "", text)).strip()
