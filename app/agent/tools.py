"""What the agent can do. The model asks; this code decides.

The important rule is enforced here, not in the prompt: a booking can only be saved if its
exact details were proposed first AND the caller has spoken since.
"""
import asyncio
import datetime as dt
import logging
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ..db import Booking, Business, Message
from ..phrases import booking_text, confirmation_sms
from ..providers.base import SMS, ToolCall, ToolResult
from ..store import BookingError, Store, normalize_phone

log = logging.getLogger(__name__)


class _Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ProposeBooking(_Args):
    """Check a booking's date, hours and space, and get the exact details to read back. Saves nothing."""
    guest_name: str = Field(min_length=1, max_length=100)
    date: dt.date = Field(description="YYYY-MM-DD. For a motel, the first night.")
    size: int = Field(description="Restaurant: number of people. Motel: number of nights.")
    time: str = Field("", pattern=r"^(([01]\d|2[0-3]):[0-5]\d)?$",
                      description="24-hour HH:MM local time. Required for a restaurant; for a motel, arrival time if given.")
    guests: int | None = Field(None, ge=1, description="Motel only: number of guests.")
    room_type: str = Field("", max_length=100, description="Motel only: a room type from KNOWLEDGE.")
    special_requests: str = Field("", max_length=300)
    phone: str = Field("", description="Mobile for the text confirmation, if not the number they're calling from.")


class ConfirmBooking(_Args):
    """Save the booking just proposed. Call only after the caller has said yes to the read-back."""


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


class TransferToHuman(_Args):
    """Connect the caller to staff. The line rings after you finish speaking."""
    reason: str = Field(max_length=200, description="One short sentence staff will hear first.")


class EndCall(_Args):
    """Hang up after your goodbye has been spoken."""


TOOLS = {"propose_booking": ProposeBooking, "confirm_booking": ConfirmBooking,
         "take_message": TakeMessage, "transfer_to_human": TransferToHuman, "end_call": EndCall}


def tool_specs() -> list[dict]:
    return [{"name": n, "description": c.__doc__, "input_schema": c.model_json_schema()} for n, c in TOOLS.items()]


class Toolbox:
    """Tools bound to one live call."""

    def __init__(self, store: Store, sms: SMS, business: Business, call_id: str, caller: str,
                 can_transfer: bool):
        self.store, self.sms, self.b = store, sms, business
        self.call_id, self.caller, self.can_transfer = call_id, caller, can_transfer
        self.language = business.language_default
        self.caller_turns = 0
        self.exit: str | None = None  # "hangup" | "transfer", once the agent asks for it
        self.transfer_reason = ""
        self.booked: list[Booking] = []
        self.messages: list[Message] = []
        self.sms_sent = 0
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
            return ToolResult(call.id, f"Invalid input. {problems}", is_error=True)
        except BookingError as e:
            return ToolResult(call.id, str(e), is_error=True)
        except Exception:
            log.exception("tool %s failed", call.name)
            return ToolResult(call.id, "That didn't work because of a system problem. Nothing was saved. "
                                       "Offer to transfer or take a message.", is_error=True)

    def _booking(self, a: ProposeBooking) -> Booking:
        return Booking(business_id=self.b.id, call_id=self.call_id, guest_name=a.guest_name.strip(),
                       phone=normalize_phone(a.phone) or self.caller, party_size_or_nights=a.size,
                       date=a.date, time=a.time, guests=a.guests, room_type=a.room_type,
                       special_requests=a.special_requests.strip(), status="confirmed", sms_status="")

    async def _propose_booking(self, a: ProposeBooking) -> str:
        self._proposal = None
        if a.phone and not normalize_phone(a.phone):
            raise BookingError("That phone number isn't valid. Ask for it again, with area code.")
        k = self._booking(a)
        await asyncio.to_thread(self.store.check_availability, self.b, k)
        self._proposal = (a, self.caller_turns)
        note = "" if k.phone else " No phone number yet: also ask for a mobile number for the text."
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
        self._proposal = None
        self.booked.append(k)
        details = booking_text(self.b.type, k, self.language)
        status = "no number"
        if k.phone:
            status = await self._text(k.phone, confirmation_sms(self.b, k, self.language))
        await asyncio.to_thread(self.store.update_booking, k.id, sms_status=status)
        self._notify(f"New booking by phone: {booking_text(self.b.type, k, 'en')}. Tel {k.phone or 'none'}")
        sent = bool(k.phone) and not status.startswith("failed")
        result = f"Saved: {details}. " + (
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
