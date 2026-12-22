"""PRACTICE MODE: a free, rule-based stand-in for the language model. NOT an AI.

It lets you type through the simulator with no accounts and no cost, using the app's real booking
rules, tools and dashboard. It understands simple sentences only. Service.session() refuses to use
it on a real phone call.
"""
import re
from collections.abc import AsyncIterator
from datetime import date, timedelta

from .base import Msg, TextDelta, ToolCall, TurnDone, Usage

_DAYS = [("monday", "lunes"), ("tuesday", "martes"), ("wednesday", "miércoles", "miercoles"), ("thursday", "jueves"),
         ("friday", "viernes"), ("saturday", "sábado", "sabado"), ("sunday", "domingo")]
_MONTHS = [("january", "enero"), ("february", "febrero"), ("march", "marzo"), ("april", "abril"), ("may", "mayo"),
           ("june", "junio"), ("july", "julio"), ("august", "agosto"), ("september", "septiembre"),
           ("october", "octubre"), ("november", "noviembre"), ("december", "diciembre")]
_NUMBERS = {w: n for n, ws in enumerate(
    ["one una uno un", "two dos", "three tres", "four cuatro", "five cinco", "six seis", "seven siete", "eight ocho",
     "nine nueve", "ten diez", "eleven once", "twelve doce"], 1) for w in ws.split()}
_NUM = r"(\d{1,2}|" + "|".join(_NUMBERS) + r")"
_YES = r"\b(yes|yeah|yep|correct|right|sure|ok|okay|sí|si|correcto|claro|perfecto|está bien)\b"
_NO = r"\b(no|nope|wrong|nothing|nada|that's all|that's it|bye|goodbye|adiós|adios|eso es todo)\b"
_STOP = set("the a an and or is are you your do does have has can i we to for of in on at my me it what how much with "
            "any there tell about please need want que de la el los las en un una es son hay tienen".split())
# Common Spanish question words, so they match notes written in English.
_ES_EN = {"piscina": "pool", "alberca": "pool", "desayuno": "breakfast", "precio": "price", "cuesta": "price",
          "cuánto": "price", "perro": "dogs", "perros": "dogs", "mascota": "pets", "mascotas": "pets",
          "estacionamiento": "parking", "menú": "menu", "cancelar": "cancellation", "dirección": "address",
          "wifi": "wi-fi", "entrada": "check-in", "salida": "check-out", "comida": "menu", "fumar": "smoking"}

_SAY = {
    "date": ("What date would you like?", "¿Para qué fecha?"),
    "nights": ("How many nights?", "¿Cuántas noches?"),
    "guests": ("How many guests?", "¿Cuántas personas?"),
    "size": ("How many people?", "¿Para cuántas personas?"),
    "time": ("What time?", "¿A qué hora?"),
    "room": ("Which room would you like: {rooms}?", "¿Qué habitación prefiere: {rooms}?"),
    "name": ("What name should I put it under?", "¿A nombre de quién?"),
    "more": ("Anything else I can help with?", "¿Algo más en que le pueda ayudar?"),
    "items": ("What would you like to order?", "¿Qué le gustaría pedir?"),
    "pickup": ("What time will you pick it up?", "¿A qué hora lo recoge?"),
    "order_name": ("What name should I put it under?", "¿A nombre de quién?"),
    "change": ("What should I change?", "¿Qué desea cambiar?"),
    "offer": ("I don't have that information. Should I connect you to staff, or take a message?",
              "No tengo esa información. ¿Le comunico con el personal o prefiere dejar un mensaje?"),
    "msg_name": ("I can take a message. What's your name?", "Puedo tomar un mensaje. ¿Cuál es su nombre?"),
    "msg_body": ("What would you like me to tell them?", "¿Qué desea que les diga?"),
    "msg_phone": ("What number should they call?", "¿A qué número deben llamarle?"),
    "help": ("I can take a booking or answer a question. Which would you like?",
             "Puedo tomar una reserva o contestar una pregunta. ¿Qué prefiere?"),
    "bye": ("Thank you for calling. Goodbye!", "Gracias por llamar. ¡Hasta luego!"),
    "transfer": ("Let me get someone who can help with that. One moment.",
                 "Permítame comunicarle con alguien que le pueda ayudar. Un momento."),
}


def _number(s: str) -> int:
    return int(s) if s.isdigit() else _NUMBERS[s]


def _find_date(t: str, today: date) -> date | None:
    if re.search(r"\b(today|tonight|hoy|esta noche)\b", t):
        return today
    if re.search(r"\btomorrow\b|(?<!la )\bmañana\b", t):
        return today + timedelta(days=1)
    for month, names in enumerate(_MONTHS, 1):
        any_name = "|".join(names)
        if m := re.search(rf"\b(?:{any_name}) (\d{{1,2}})|\b(\d{{1,2}})(?:st|nd|rd|th)?(?: de| of)? (?:{any_name})\b", t):
            return _next(today, month, int(m[1] or m[2]))
    if m := re.search(r"\b(\d{1,2})/(\d{1,2})\b", t):
        return _next(today, int(m[1]), int(m[2]))
    for i, names in enumerate(_DAYS):
        if re.search(rf"\b({'|'.join(names)})\b", t):
            return today + timedelta(days=(i - today.weekday()) % 7 or 7)
    return None


def _next(today: date, month: int, day: int) -> date | None:
    try:
        d = date(today.year, month, day)
        return d if d >= today else d.replace(year=today.year + 1)
    except ValueError:
        return None


def _find_time(t: str, expected: bool) -> str:
    m = (re.search(rf"\b{_NUM}(?::(\d\d))?\s*([ap])\.?\s?m\b", t) or re.search(r"\b(\d{1,2}):(\d\d)()", t)
         or re.search(rf"\b(?:at|a las?) {_NUM}()()\b", t) or (expected and re.search(rf"\b{_NUM}()()\b", t)))
    if not m:
        return ""
    hour, minute, half = _number(m[1]), int(m[2] or 0), m[3]
    if half == "p" and hour < 12 or not half and 1 <= hour <= 10:  # "at 7" means the evening
        hour += 12
    elif half == "a" and hour == 12:
        hour = 0
    return f"{hour:02d}:{minute:02d}" if hour < 24 and minute < 60 else ""


def _find_count(t: str, words: str, expected: bool) -> int | None:
    m = re.search(rf"\b{_NUM} (?:{words})", t) or (expected and re.search(rf"\b{_NUM}\b", t))
    return _number(m[1]) if m else None


class PracticeLLM:
    model = "practice"

    async def complete(self, system: str, prompt: str) -> tuple[str, Usage]:
        return "", Usage()  # the app then writes its own plain summary

    async def stream(self, system: str, context: str, messages: list[Msg],
                     tools: list[dict]) -> AsyncIterator[TextDelta | TurnDone]:
        # What we know so far travels with our own last reply, like a real model's raw turn.
        last = next((m.raw for m in reversed(messages) if m.role == "assistant" and m.raw), None)
        state = dict(last or {"ask": "", "slots": {}})
        state["slots"] = dict(state["slots"])
        turn = _Turn(system, context, state)
        text, call = turn.after_tool(messages[-1].tool_results[0]) if messages[-1].role == "tool" \
            else turn.reply(messages[-1].text)
        if text:
            yield TextDelta(text)
        calls = [ToolCall(f"practice{len(messages)}", *call)] if call else []
        yield TurnDone(Msg("assistant", text, calls, raw=turn.state), Usage(), "tools" if calls else "end")


class _Turn:
    def __init__(self, system: str, context: str, state: dict):
        self.state, self.slots = state, state["slots"]
        knowledge = system.partition("KNOWLEDGE (the only facts you may rely on):")[2]
        self.facts, _, rest = knowledge.partition("\nHOURS: ")
        self.hours = rest.split("\n")[0]
        self.today = date.fromisoformat(re.search(r"\d{4}-\d\d-\d\d", context)[0])
        self.motel = "number of nights" in context
        self.has_caller_id = "Caller ID: available" in context
        self.menu = re.findall(r"^- (.+) \$[\d.]+$", system.partition("\nPICKUP MENU\n")[2], re.M)
        self.rooms = re.findall(r"^\s*- ([^,\n]*room)\b.*\$", self.facts, re.M | re.I) if self.motel else []

    def say(self, key: str) -> str:
        return _SAY[key][self.state.get("lang") == "es"].format(rooms=", ".join(self.rooms))

    def ask(self, key: str, before: str = "") -> tuple[str, None]:
        self.state["ask"] = key
        return f"{before} {self.say(key)}".strip(), None

    def reply(self, message: str) -> tuple[str, tuple | None]:
        notes, _, said = message.partition("\n")
        self.state["lang"] = "es" if "speaking Spanish" in notes else "en"
        said = said.strip()
        t, asked = said.lower(), self.state["ask"]

        if asked == "msg_name":
            self.slots["msg_name"] = self._name(said)
            return self.ask("msg_body")
        if asked == "msg_body":
            self.slots["msg_body"] = said
            return self.ask("msg_phone")
        if asked == "msg_phone":
            digits = re.sub(r"\D", "", said)
            return "", ("take_message", {"name": self.slots["msg_name"][:100], "message": self.slots["msg_body"][:1000],
                                         "callback_number": digits if len(digits) >= 7 else "the number they called from",
                                         **self._sort_message(self.slots["msg_body"].lower())})
        if re.search(r"\b(message|call me back|mensaje|recado)\b", t):
            return self.ask("msg_name")
        if re.search(r"\b(person|human|manager|staff|someone|complain\w*|refund|persona real|gerente|encargado|personal|"
                     r"queja|reembolso|alguien)\b", t) or asked == "offer" and re.search(_YES, t):
            return self.say("transfer"), ("transfer_to_human", {"reason": said[:200]})
        if asked == "confirm" and re.search(_YES, t) and not re.search(r"\bno\b", t):
            return "", ("confirm_order" if self.state.pop("ordering", False) else "confirm_booking", {})
        if asked in ("more", "offer", "") and re.search(_NO, t) and not self._wants_booking(t):
            return self.say("bye"), ("end_call", {})

        if self.menu and (asked in ("items", "pickup", "order_name") or not self._wants_booking(t) and re.search(
                r"\b(order|pick ?up|takeout|take out|to go|pedido|pedir|ordenar|para llevar)\b", t)):
            return self._order(said, t, asked)
        before = dict(self.slots)
        question = "?" in t or re.match(r"(what|when|where|how|do|is|are|can i bring|qué|cuándo|dónde|cuánto|tienen|hay)\b", t)
        if question and not self._wants_booking(t):
            return self._answer(t, asked)
        booking = asked in ("date", "nights", "guests", "size", "time", "room", "name", "confirm", "change")
        if booking or self._wants_booking(t):
            if asked in ("more", ""):
                self.slots.clear()
            self._fill(said, t, asked)
            if asked == "confirm" and self.slots == before:
                return self.ask("change")
            return self._next_step()
        return self.ask("help") if len(t.split()) < 3 else self._answer(t, asked)

    def _order(self, said: str, t: str, asked: str) -> tuple[str, tuple | None]:
        if asked not in ("items", "pickup", "order_name"):
            self.slots.clear()
        s, found = self.slots, []
        for name in self.menu:
            one = re.escape(name.lower().removesuffix("s"))
            if m := re.search(rf"(?:\b{_NUM} )?\b{one}s?\b", t):
                found.append({"name": name, "quantity": _number(m[1]) if m[1] else 1})
        s["items"] = found or s.get("items")
        if when := _find_time(t, asked == "pickup"):
            s["time"] = when
        if asked == "order_name":
            s["name"] = self._name(said)
        for slot, question in (("items", "items"), ("time", "pickup"), ("name", "order_name")):
            if not s.get(slot):
                return self.ask(question)
        return "", ("propose_order", {"name": s["name"], "items": s["items"], "pickup_time": s["time"]})

    @staticmethod
    def _sort_message(t: str) -> dict:
        if re.search(r"\b(urgent|emergency|leak\w*|flood\w*|locked out|smoke|no heat|not cooling|no hot water|"
                     r"urgente|emergencia|fuga|humo|sin calefacción|sin agua)\b", t):
            return {"kind": "urgent"}
        if re.search(r"\b(catering|wedding|party|event|group|crew|boda|fiesta|evento|grupo)\b", t):
            return {"kind": "group", "group_size": _find_count(t, r"\w*\s?(?:people|guests?|of us|personas?)", False)}
        return {}

    def _wants_booking(self, t: str) -> bool:
        return bool(re.search(r"\b(book|booking|reserv\w*|table|mesa|need a room|want a room|a room for|habitación para|"
                              r"quiero una habitación|cuarto para)\b", t))

    def _fill(self, said: str, t: str, asked: str) -> None:
        s = self.slots
        if d := _find_date(t, self.today):
            s["date"] = d.isoformat()
        if self.motel:
            found = {"nights": _find_count(t, "nights?|noches?", asked == "nights"),
                     "guests": _find_count(t, "people|guests?|adults?|of us|personas?|adultos?|huéspedes", asked == "guests")}
            for room in sorted(self.rooms, key=len, reverse=True):
                if room.lower() in t or room.lower().removesuffix(" room") in t:
                    s["room"] = room
                    break
        else:
            found = {"size": _find_count(t, "people|guests?|personas?|of us", asked == "size")}
            if m := re.search(rf"\b(?:table for|party of|mesa para) {_NUM}\b", t):
                found["size"] = _number(m[1])
            if when := _find_time(t, asked == "time"):
                s["time"] = when
        s.update({k: v for k, v in found.items() if v})
        if asked == "name" or re.search(r"\b(name is|name's|under the name|a nombre de|me llamo|mi nombre es)\b", t):
            s["name"] = self._name(said)

    @staticmethod
    def _name(said: str) -> str:
        said = re.split(r"(?i)\b(?:name is|name's|under the name(?: of)?|a nombre de|me llamo|mi nombre es|it's|under|i'm|soy)\b",
                        said)[-1]
        return re.split(r"[,.;!?]", said.strip())[0].strip()[:100] or "Guest"

    def _next_step(self) -> tuple[str, tuple | None]:
        s = self.slots
        for key in (["date", "nights", "guests", "room", "name"] if self.motel else ["date", "size", "time", "name"]):
            if key not in s and not (key == "room" and not self.rooms):
                return self.ask(key)
        args = {"guest_name": s["name"], "date": s["date"], "size": s["nights"] if self.motel else s["size"]}
        args |= {"guests": s["guests"], "room_type": s.get("room", "")} if self.motel else {"time": s["time"]}
        return "", ("propose_booking", args)

    def _answer(self, t: str, asked: str) -> tuple[str, tuple | None]:
        es = self.state["lang"] == "es"
        if re.search(r"\b(hours|open|close|closed|horario|abren|abiertos|cierran)\b", t):
            found = [("Horario: " if es else "Our hours are: ") + self.hours + "."]
        else:
            words = {_ES_EN.get(w, w) for w in re.findall(r"[\w-]+", t)} - _STOP
            if words & {"price", "prices", "cost", "rate", "rates", "cheap"}:
                words.add("$")
            if words & {"address", "located", "location", "where", "dónde"}:
                words |= {"address"}
            lines = [x.strip(" -") for x in self.facts.splitlines() if x.strip().startswith(("-", "ADDRESS")) or "All " in x]
            scored = [(sum(bool(re.search(rf"\b{re.escape(w.rstrip('s'))}", x.lower())) if w != "$" else w in x
                           for w in words), x) for x in lines]
            best = max((n for n, _ in scored), default=0)
            found = [x for n, x in scored if best and n == best][:2]
        if not found:
            return self.ask("offer")[0], ("note_question", {"question": t[:200]}) if len(t) >= 3 else None
        # If they asked mid-booking, answer and pick the booking up again.
        follow = asked if asked in _SAY and asked not in ("offer", "help") else "more"
        return self.ask(follow, " ".join(found))

    def after_tool(self, result) -> tuple[str, tuple | None]:
        es, text = self.state["lang"] == "es", result.content
        if text.startswith("Order checked"):
            self.state.update(ask="confirm", ordering=True)
            details = text.partition("ask if it's right: ")[2].rstrip(".")
            return (f"Le repito: {details}. ¿Es correcto?" if es else f"Let me read that back: {details}. Is that right?"), None
        if text.startswith("Saved: order"):
            return self.ask("more", "Su pedido está listo para la cocina." if es else "Your order is in.")
        if text.startswith(("Too soon", "Closed at that time. Check HOURS and suggest another time today")):
            self.slots.pop("time", None)
            return self.ask("pickup", "Lo siento, a esa hora no es posible." if es else "I'm sorry, that time doesn't work.")
        if text.startswith("Available"):
            details = text.partition("ask if it's right: ")[2].split(". No phone")[0].rstrip(".")
            self.state["ask"] = "confirm"
            return (f"Le repito: {details}. ¿Es correcto?" if es else f"Let me read that back: {details}. Is that right?"), None
        if text.startswith("Saved"):
            return self.ask("more", "Su reserva está confirmada." if es else "You're booked.")
        if text.startswith("Message saved"):
            return self.ask("more", "Le paso el mensaje al personal." if es else "I'll pass that on to staff.")
        if "Staff can't be reached" in text:
            return self.ask("msg_name")
        self.slots.pop("date", None)
        self.slots.pop("time", None)
        return self.ask("date", "Lo siento, eso no está disponible." if es else f"I'm sorry, I can't book that. {text}")
