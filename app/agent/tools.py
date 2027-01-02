"""What the agent can do. The model asks; this code decides.

The important rule is enforced here, not in the prompt: a booking can only be saved if its
exact details were proposed first AND the caller has spoken since.
"""
import asyncio
import datetime as dt
import logging
import re
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ..business import is_open_at
from ..db import Booking, Business, Message, Order
from ..phrases import booking_text, confirmation_sms, order_sms, order_text, say
from ..providers.base import SMS, ToolCall, ToolResult
from ..store import BookingError, Store, normalize_phone

log = logging.getLogger(__name__)


class _Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ProposeBooking(_Args):
    """Check a booking's date, hours and space, and get the exact details to read back. Saves nothing."""
    guest_name: str = Field(min_length=1, max_length=100, description="The name the caller gave. Ask for it; never make one up.")
    date: dt.date = Field(description="YYYY-MM-DD. For a motel, the first night.")
    size: int = Field(description="Restaurant: number of people. Motel: number of nights.")
    time: str = Field("", pattern=r"^(([01]\d|2[0-3]):[0-5]\d)?$",
                      description="24-hour HH:MM local time. Required for a restaurant; for a motel, leave it out unless the caller gives an arrival time.")
    guests: int | None = Field(None, ge=1, description="Motel only: number of guests.")
    room_type: str = Field("", max_length=100, description="Motel only: a room type from KNOWLEDGE.")
    special_requests: str = Field("", max_length=300, description="Only something extra the caller asked for, such as an "
                                                                   "allergy or a high chair. Otherwise leave it out.")
    phone: str = Field("", description="Mobile for the text confirmation, if not the number they're calling from.")


class ConfirmBooking(_Args):
    """Save the booking just proposed. Call only after the caller has said yes to the read-back. Takes no details:
    if anything changed, call propose_booking again instead."""


class TakeMessage(_Args):
    """Record a message for staff. It goes on their follow-up list."""
    name: str = Field(max_length=100)
    callback_number: str = Field(max_length=40)
    message: str = Field(max_length=1000)
    subject: str = Field("", max_length=100, description="What it's about, in English, under 8 words. "
                                                         "Example: Left a grey jacket at lunch")
    kind: Literal["message", "group", "urgent"] = Field(
        "message", description="urgent: someone should act within the hour, such as a leak, a lockout, no heat, a "
                               "safety worry, or a problem for a guest who is here now. group: a big party, event, "
                               "catering or block of rooms. message: anything else.")
    group_size: int | None = Field(None, ge=1, le=10_000, description="Group only: number of people, if given.")
    group_when: str = Field("", max_length=100, description="Group only: the date or period, as the caller put it.")
    group_occasion: str = Field("", max_length=100, description="Group only: such as catering, wedding, work crew.")


class NoteQuestion(_Args):
    """Record a question about the business that KNOWLEDGE doesn't answer, so the owner can add the answer.
    Tell the caller you don't have that information in the same turn. Not for complaints, bookings or off-topic talk."""
    question: str = Field(min_length=3, max_length=200, description="The question in general form, without names or "
                                                                    "personal details. Example: Do you have high chairs?")


class OrderItem(_Args):
    name: str = Field(max_length=80, description="Exactly as written in PICKUP MENU.")
    quantity: int = Field(1, ge=1, le=50)
    note: str = Field("", max_length=100, description="Such as no onion, or an allergy.")


class ProposeOrder(_Args):
    """Check a pickup order for today and get the exact details and total to read back. Saves nothing."""
    name: str = Field(min_length=1, max_length=100)
    items: list[OrderItem] = Field(min_length=1, max_length=30)
    pickup_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$", description="24-hour HH:MM local time, today.")
    phone: str = Field("", description="Mobile for the text confirmation, if not the number they're calling from.")


class ConfirmOrder(_Args):
    """Save the order just proposed. Call only after the caller has said yes to the read-back."""


class TransferToHuman(_Args):
    """Connect the caller to staff. The line rings after you finish speaking."""
    reason: str = Field(max_length=200, description="One short sentence staff will hear first.")


class EndCall(_Args):
    """Hang up after your goodbye has been spoken. Use it once the caller says goodbye or needs nothing else."""


TOOLS = {"propose_booking": ProposeBooking, "confirm_booking": ConfirmBooking,
         "take_message": TakeMessage, "note_question": NoteQuestion, "propose_order": ProposeOrder,
         "confirm_order": ConfirmOrder, "transfer_to_human": TransferToHuman, "end_call": EndCall}
ORDER_TOOLS = ("propose_order", "confirm_order")
# What models put down when no one has given a name yet.
NOT_A_NAME = re.compile(r"\b(?:you|your|my|wife|husband|family|guest|caller|customer|unknown|name)\b", re.I)
# "None", or only the booking over again: "Please reserve a table for two."
NOT_A_REQUEST = re.compile(r"(?:none|no|n/a|ninguna|ninguno|(?:please )?(?:reserve|book)? ?(?:a |the )?(?:table|room) for (?:\w+|\d+)(?: people| guests)?|"
                           r"(?:reservar )?(?:una )?(?:mesa|habitaci\u00f3n) para (?:\w+|\d+)(?: personas)?)\.?", re.I)
PICKUP_NOTICE = dt.timedelta(minutes=10)


def takes_orders(b: Business) -> bool:
    return b.type == "restaurant" and bool(b.menu)


def tool_specs(b: Business | None = None) -> list[dict]:
    return [{"name": n, "description": c.__doc__, "input_schema": c.model_json_schema()} for n, c in TOOLS.items()
            if n not in ORDER_TOOLS or b and takes_orders(b)]


class Toolbox:
    """Tools bound to one live call."""

    def __init__(self, store: Store, sms: SMS, business: Business, call_id: str, caller: str,
                 can_transfer: bool, test: bool = False):
        self.store, self.sms, self.b = store, sms, business
        self.call_id, self.caller, self.can_transfer = call_id, caller, can_transfer
        self.test = test  # from the owner app: there is no caller ID, so no one to text
        self.language = business.language_default
        self.caller_turns = 0
        self.exit: str | None = None  # "hangup" | "transfer", once the agent asks for it
        self.transfer_reason = ""
        self.booked: list[Booking] = []
        self.messages: list[Message] = []
        self.orders: list[Order] = []
        self.held: Booking | None = None  # being offered right now, for the live map
        self.sms_sent = 0
        self._order: tuple[Order, int] | None = None
        self._last_order = ""
        self._proposal: tuple[ProposeBooking, int] | None = None
        self._last_saved: tuple[ProposeBooking, str] | None = None
        self._background: set[asyncio.Task] = set()

    async def run(self, call: ToolCall) -> ToolResult:
        try:
            if call.name not in TOOLS:
                raise BookingError(f"There is no tool called {call.name}.")
            args = TOOLS[call.name].model_validate(call.input)
            return ToolResult(call.id, await getattr(self, f"_{call.name}")(args))
        except ValidationError as e:
            problems = "; ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors())
            fix = " To change a detail, call propose_booking with all the details." if call.name == "confirm_booking" else ""
            return ToolResult(call.id, f"Invalid input. {problems}.{fix}", is_error=True)
        except BookingError as e:
            return ToolResult(call.id, str(e), is_error=True)
        except Exception:
            log.exception("tool %s failed", call.name)
            return ToolResult(call.id, "That didn't work because of a system problem. Nothing was saved. "
                                       "Offer to transfer or take a message.", is_error=True)

    def _booking(self, a: ProposeBooking) -> Booking:
        phone, request = normalize_phone(a.phone), a.special_requests.strip()
        if phone in {normalize_phone(x or "") for x in (self.b.agent_number, self.b.phone_number,
                                                        self.b.forward_to_human_number, self.b.notify_number)}:
            phone = ""  # the business's own number, not the caller's
        return Booking(business_id=self.b.id, call_id=self.call_id, guest_name=a.guest_name.strip(),
                       phone=phone or self.caller, party_size_or_nights=a.size,
                       date=a.date, time=a.time, guests=a.guests, room_type=a.room_type,
                       special_requests="" if NOT_A_REQUEST.fullmatch(request) else request, status="confirmed", sms_status="")

    def read_back(self) -> str:
        """The details just checked, as a question to the caller."""
        details = booking_text(self.b.type, self._booking(self._proposal[0]), self.language).rstrip(".") if self._proposal else \
            order_text(self._order[0], self.language) if self._order else ""
        return details and say("read_back", self.language).format(details)

    def waiting(self) -> str:
        """The booking or order read back but not saved, for the model to keep in mind."""
        if self._proposal:
            return f"booking: {booking_text(self.b.type, self._booking(self._proposal[0]), 'en')}"
        return f"order: {order_text(self._order[0], 'en')}" if self._order else ""

    async def _propose_booking(self, a: ProposeBooking) -> str:
        self._proposal = self.held = None
        if NOT_A_NAME.search(a.guest_name):
            raise BookingError("That isn't a name. Ask the caller what name to put it under.")
        if a.phone and not normalize_phone(a.phone):
            raise BookingError("That phone number isn't valid. Ask for it again, with area code.")
        k = self._booking(a)
        same = ("guest_name", "date", "time", "party_size_or_nights", "guests", "room_type")
        if done := next((x for x in self.booked if all(getattr(x, f) == getattr(k, f) for f in same)), None):
            if k.special_requests and k.special_requests != done.special_requests:
                done.special_requests = "; ".join(filter(None, (done.special_requests, k.special_requests)))[:300]
                await asyncio.to_thread(self.store.update_booking, done.id, special_requests=done.special_requests)
                self._notify(f"Request added to {done.guest_name}'s booking: {k.special_requests}")
                return ("Already booked, and the request is now on the booking for staff to see. Say only that. Don't promise "
                        "it can be met. For an allergy, say what KNOWLEDGE says and that they should tell their server.")
            return "Already booked. Don't book it again. Answer what the caller just asked."
        await asyncio.to_thread(self.store.check_availability, self.b, k)
        self._proposal, self.held = (a, self.caller_turns), k
        note = "" if k.phone or self.test else \
            " No phone number yet: ask once for a mobile number for the text. A yes is enough to save it without one."
        return f"Available, NOT saved yet. Read this back and ask if it's right: " \
               f"{booking_text(self.b.type, k, self.language)}.{note}"

    async def _confirm_booking(self, _: ConfirmBooking) -> str:
        if not self._proposal:
            if self._last_saved:
                return self._last_saved[1]  # repeated call: already done, don't save twice
            raise BookingError("Nothing to confirm. Call propose_booking first.")
        a, turn = self._proposal
        if self.caller_turns <= turn:
            raise BookingError("Not saved: the caller hasn't answered yet. Read the details back and wait for a yes.")
        k = await asyncio.to_thread(self.store.save_booking, self.b, self._booking(a))
        self._proposal = self.held = None
        self.booked.append(k)
        details = booking_text(self.b.type, k, self.language)
        status = "no number"
        if k.phone:
            status = await self._text(k.phone, confirmation_sms(self.b, k, self.language))
        await asyncio.to_thread(self.store.update_booking, k.id, sms_status=status)
        self._notify(f"New booking by phone: {booking_text(self.b.type, k, 'en')}. Tel {k.phone or 'none'}")
        sent = bool(k.phone) and not status.startswith("failed")
        result = f"Saved: {details}. " + (
            "This is a test call, so don't mention a text." if self.test and not k.phone else
            "A text confirmation is on its way." if sent else
            "The text could NOT be sent. Tell the caller the booking is saved but they won't get a text.")
        self._last_saved = (a, result)
        return result

    async def _take_message(self, a: TakeMessage) -> str:
        number = normalize_phone(a.callback_number)
        if not number and sum(c.isdigit() for c in a.callback_number) < 7:  # "the number I'm calling from"
            number = self.caller
        facts = {"size": a.group_size, "when": a.group_when.strip(), "occasion": a.group_occasion.strip()}
        m = Message(business_id=self.b.id, call_id=self.call_id, name=a.name.strip(),
                    callback_number=number or a.callback_number, body=a.message, kind=a.kind,
                    subject=a.subject.strip(),
                    facts={k: v for k, v in facts.items() if v} if a.kind == "group" else {})
        await asyncio.to_thread(self.store.save_message, m)
        self.messages.append(m)
        prefix = {"urgent": "URGENT. ", "group": "Group inquiry. "}.get(m.kind, "")
        self._notify(f"{prefix}Phone message from {m.name or 'a caller'} ({m.callback_number}): {m.body}")
        return "Message saved for staff."

    async def _note_question(self, a: NoteQuestion) -> str:
        await asyncio.to_thread(self.store.note_gap, self.b.id, a.question, self.language)
        return "Noted for the owner. Don't mention this. Offer staff or a message if you haven't yet."

    async def _propose_order(self, a: ProposeOrder) -> str:
        self._order = None
        if not takes_orders(self.b):
            raise BookingError("This business doesn't take orders by phone.")
        if a.phone and not normalize_phone(a.phone):
            raise BookingError("That phone number isn't valid. Ask for it again, with area code.")
        menu = {x["name"].casefold(): x for x in self.b.menu}
        if unknown := [x.name for x in a.items if x.name.strip().casefold() not in menu]:
            raise BookingError(f"Not on the pickup menu: {', '.join(unknown)}. Offer something that is.")
        now = dt.datetime.now(ZoneInfo(self.b.timezone)).replace(tzinfo=None)
        when = dt.datetime.combine(now.date(), dt.time.fromisoformat(a.pickup_time))
        if when < now + PICKUP_NOTICE:
            raise BookingError(f"Too soon. It's {now:%H:%M} now, and an order needs at least 10 minutes. Suggest a later time.")
        if not is_open_at(self.b, when):
            raise BookingError("Closed at that time. Check HOURS and suggest another time today.")
        items = [{"qty": x.quantity, "name": (m := menu[x.name.strip().casefold()])["name"], "note": x.note.strip(),
                  "price": m["price"]} for x in a.items]
        o = Order(business_id=self.b.id, call_id=self.call_id, name=a.name.strip(), items=items, date=now.date(),
                  phone=normalize_phone(a.phone) or self.caller, time=a.pickup_time, stage="new")
        self._order = (o, self.caller_turns)
        return f"Order checked, NOT saved yet. Read this back and ask if it's right: {order_text(o, self.language)}."

    async def _confirm_order(self, _: ConfirmOrder) -> str:
        if not self._order:
            if self._last_order:
                return self._last_order  # repeated call: already done
            raise BookingError("Nothing to confirm. Call propose_order first.")
        o, turn = self._order
        if self.caller_turns <= turn:
            raise BookingError("Not saved: the caller hasn't answered yet. Read the order back and wait for a yes.")
        o = await asyncio.to_thread(self.store.save_order, o)
        self._order = None
        self.orders.append(o)
        status = await self._text(o.phone, order_sms(self.b, o, self.language)) if o.phone else "failed"
        self._notify(f"New pickup order {o.number}: {order_text(o, 'en')}. Tel {o.phone or 'none'}")
        self._last_order = f"Saved: order number {o.number}, {order_text(o, self.language)}. " + (
            "They won't get a text." if status.startswith("failed") else "A text confirmation is on its way.")
        return self._last_order

    async def _transfer_to_human(self, a: TransferToHuman) -> str:
        if not self.can_transfer:
            raise BookingError("Staff can't be reached right now. Offer to take a message instead.")
        self.exit, self.transfer_reason = "transfer", a.reason
        return "Connecting to staff."

    async def _end_call(self, _: EndCall) -> str:
        self.exit = "hangup"
        return "Hanging up."

    async def _text(self, to: str, body: str) -> str:
        self.sms_sent += 1
        try:
            return await asyncio.wait_for(self.sms.send(to, self.b.agent_number, body), 5)
        except Exception as e:
            log.exception("SMS failed")
            return f"failed: {type(e).__name__}"

    def _notify(self, body: str) -> None:
        """Tell the business, without making the caller wait."""
        if self.b.notify_number:
            t = asyncio.create_task(self._text(self.b.notify_number, body))
            self._background.add(t)
            t.add_done_callback(self._background.discard)

    async def settle(self) -> None:
        if self._background:
            await asyncio.wait(self._background, timeout=6)
