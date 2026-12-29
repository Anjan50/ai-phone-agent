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
    return re.sub(r"\s+", " ", re.sub(r"</?think>|[*_#`\u2600-\u27bf\ufe0f\U0001f000-\U0001faff]|\[[^\]]*\]", "", text)).strip()


_CLAIM = re.compile(r"\b(?:you(?:'|\u2019)?re (?:all )?(?:booked|set)|you are (?:all )?(?:booked|set)|"
                    r"(?:booking|reservation|table|room|order) (?:is|has been) (?:now )?(?:booked|saved|confirmed|reserved|placed)|"
                    r"(?:hold|holding|saved|booked|reserved) your (?:reservation|booking|table|room)|"
                    r"text confirmation is on (?:the|its) way|"
                    r"(?:reserva|reservaci\u00f3n|pedido|mesa|habitaci\u00f3n) (?:est\u00e1|queda|ha sido) (?:confirmad|guardad|reservad)[oa])", re.I)
_WARM = re.compile(r"\b(?:(?:look forward to|excited to) (?:seeing|welcoming|having)|see you (?:then|soon|tomorrow|tonight|on|at)|"
                   r"(?:lo|la|le|los|las|les) esperamos|nos vemos)", re.I)


def claims_saved(text: str, warm: bool = True) -> bool:
    """Whether the model spoke as if a booking or order had gone through. Questions don't count.
    "See you then" counts only while something is waiting to be confirmed (warm)."""
    return any((_CLAIM.search(s) or warm and _WARM.search(s)) and not s.rstrip().endswith("?")
               for s in re.split(r"(?<=[.!?])\s+", text))


_YES = re.compile(r"(?:yes|yep|yeah|yup|correct|perfect|right|sure|that(?:'|\u2019)?s (?:right|correct)|sounds good|"
                  r"s\u00ed|si|correcto|claro|perfecto|as\u00ed es|est\u00e1 bien)\b", re.I)
_BUT = re.compile(r"\b(?:no|not|but|actually|instead|change|make|wait|except|pero|cambi\w*|mejor|espere)\b", re.I)


_BYE = re.compile(r"\b(?:bye|goodbye|good night|that(?:'|\u2019)?s (?:all|it|everything)|no,? thank(?:s| you)|"
                  r"adi\u00f3s|hasta luego|eso es todo|es todo|no,? gracias)\b", re.I)


def farewell(text: str) -> bool:
    """Whether the caller is finishing the call."""
    return bool(_BYE.search(text)) and "?" not in text and len(text.split()) <= 10


def plain_yes(text: str) -> bool:
    """A short, clear yes with nothing added. Anything longer is left to the model."""
    return bool(_YES.match(text.strip(" \u00a1\u00bf"))) and len(text.split()) <= 6 and "?" not in text and not _BUT.search(text)
