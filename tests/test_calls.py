"""Acceptance tests (spec A5): whole calls through the real engine, with scripted model replies."""
import asyncio
import io
import wave

from app.agent.speech import claims_saved, clean, farewell, plain_yes
from app.agent.tools import NOT_A_REQUEST
from app.providers.tts import SilentTTS

from .conftest import CALLER, FakeSMS, Phone, ScriptedLLM, local_day


def room(b, **kw):
    return {"guest_name": "Maria Lopez", "date": str(local_day(b, 5)), "size": 2, "guests": 2,
            "room_type": "Queen room", **kw}


async def test_books_a_room_end_to_end(svc, motel):
    p = Phone(svc, motel, ScriptedLLM(
        {"text": "Let me check.", "tools": [("propose_booking", room(motel))]},
        {"text": "Two nights for Maria Lopez. Is that right?"},
        {"tools": [("confirm_booking", {})]},
        {"text": "You're all set. A text is on its way. Anything else?"},
        {"text": "Take care!", "tools": [("end_call", {})]}))
    await p.say("I'd like a queen room for two nights")
    await p.quiet()
    assert svc.store.bookings() == []  # nothing saved before the yes
    await p.say("Yes, that's right")
    await p.say("No thanks, bye")
    call = await p.ended()

    k, = svc.store.bookings()
    assert (k.guest_name, k.party_size_or_nights, k.date, k.sms_status) == ("Maria Lopez", 2, local_day(motel, 5), "queued")
    guest, staff = p.sms.sent
    assert guest[0] == CALLER and guest[1] == motel.agent_number and "Maria Lopez" in guest[2]
    assert staff[0] == motel.notify_number
    assert call.outcome == "booked" and call.summary == "Caller booked a room." and call.next_action == "hangup"
    assert call.ended_at and call.cost_usd > 0 and call.cost_breakdown["sms"] > 0
    assert [x["role"] for x in call.transcript][:2] == ["agent", "caller"]
    with wave.open(io.BytesIO(svc.recordings.load(call.recording_url))) as w:
        assert w.getnchannels() == 2 and w.getframerate() == 8000 and w.getnframes() > 0
    assert "Maria Lopez" == svc.store.caller(motel.id, CALLER).name


async def test_cannot_save_without_a_yes(svc, motel):
    llm = ScriptedLLM({"tools": [("propose_booking", room(motel)), ("confirm_booking", {})]}, {"text": "Is that right?"})
    p = Phone(svc, motel, llm)
    await p.say("Book me two nights")
    await p.hang_up()
    assert svc.store.bookings() == [] and p.sms.sent == []
    assert llm.seen[1][-1].tool_results[1].is_error


async def test_repeated_confirm_saves_once(svc, motel):
    p = Phone(svc, motel, ScriptedLLM(
        {"tools": [("propose_booking", room(motel))]}, {"text": "Right?"},
        {"tools": [("confirm_booking", {}), ("confirm_booking", {})]}, {"text": "Done."}))
    await p.say("Two nights please")
    await p.say("Yes")
    await p.hang_up()
    assert len(svc.store.bookings()) == 1


async def test_failed_text_is_reported_not_hidden(svc, motel):
    llm = ScriptedLLM({"tools": [("propose_booking", room(motel))]}, {"text": "Right?"},
                      {"tools": [("confirm_booking", {})]}, {"text": "Saved, but no text."})
    p = Phone(svc, motel, llm, sms=FakeSMS("failed: unregistered"))
    await p.say("Two nights please")
    await p.say("Yes")
    await p.hang_up()
    assert "could NOT be sent" in llm.seen[-1][-1].tool_results[0].content
    assert svc.store.bookings()[0].sms_status.startswith("failed")


async def test_switches_language_both_ways(svc, motel):
    spoken = []

    class Voice(SilentTTS):
        async def stream(self, text, language, voice_id=""):
            spoken.append((language, text))
            async for c in super().stream(text, language):
                yield c
    llm = ScriptedLLM({"text": "Claro que sí."}, {"text": "Of course."}, {"text": "Sure."})
    p = Phone(svc, motel, llm, tts=Voice(0.001))
    await p.say("Hola, quiero una habitación", "es")
    await p.say("Actually, let's do English", "en")
    await p.say("no", "es")  # "no" is the same word in both: must not flip the language
    call = await p.hang_up()
    assert ("es", "Claro que sí.") in spoken and ("en", "Of course.") in spoken and ("en", "Sure.") in spoken
    assert ("es", "Soy un asistente automático. Esta llamada puede ser grabada.") in spoken  # notices again, in Spanish
    assert "speaking Spanish" in llm.seen[0][-1].text and "speaking English" in llm.seen[1][-1].text
    assert call.language == "en"


async def test_spanish_booking_gets_spanish_text(svc, motel):
    p = Phone(svc, motel, ScriptedLLM({"tools": [("propose_booking", room(motel))]}, {"text": "¿Es correcto?"},
                                      {"tools": [("confirm_booking", {})]}, {"text": "Listo."}))
    await p.say("Quiero una habitación por dos noches", "es")
    await p.say("Sí, está bien", "es")
    await p.hang_up()
    assert "reserva confirmada" in p.sms.sent[0][2] and "2 noches" in p.sms.sent[0][2]


async def test_opening_has_notices_and_prompt_has_the_rules(svc, motel):
    llm = ScriptedLLM()
    p = Phone(svc, motel, llm)
    await p.say("Hi")
    await p.hang_up()
    assert "Desert Rose Motel" in p.lines[0]["text"]
    assert "automated assistant" in p.lines[0]["text"] and "may be recorded" in p.lines[0]["text"]
    assert "Never invent facts" in llm.system and "Queen room" in llm.system and "{{" not in llm.system


async def test_transfer_hands_over_with_a_reason(svc, motel):
    p = Phone(svc, motel, ScriptedLLM({"tools": [("transfer_to_human", {"reason": "Wants a refund"})]}))
    await p.say("I want a refund")
    call = await p.ended()
    assert (call.next_action, call.outcome, call.transfer_reason) == ("transfer", "transferred", "Wants a refund")
    assert "Let me get someone" in p.said() and p.media.closed


async def test_unanswered_transfer_takes_a_message_on_the_same_recording(svc, motel):
    p = Phone(svc, motel, ScriptedLLM({"tools": [("transfer_to_human", {"reason": "Refund"})]}))
    await p.say("I want a refund")
    call = await p.ended()
    first = len(svc.recordings.load(call.recording_url))
    llm = ScriptedLLM({"tools": [("transfer_to_human", {"reason": "again"})]},
                      {"tools": [("take_message", {"name": "Bo", "callback_number": "520-555-0142", "message": "Refund"})]},
                      {"text": "Got it."})
    p2 = Phone(svc, motel, llm, call=call, resumed=True)
    await p2.say("Tell them I want my money back")
    done = await p2.hang_up()
    assert "no one could pick up" in p2.said()
    assert llm.seen[1][-1].tool_results[0].is_error  # can't transfer in circles
    assert "I want a refund" in llm.context
    assert done.messages[0].callback_number == CALLER and done.outcome == "info"
    assert len(svc.recordings.load(done.recording_url)) > first
    assert done.transcript[0] == call.transcript[0]


async def test_caller_can_interrupt(svc, motel):
    llm = ScriptedLLM({"text": "We have queen rooms and double queen rooms and they all include parking."}, {"text": "Yes."})
    p = Phone(svc, motel, llm, tts=SilentTTS(0.02))
    await p.say("What rooms do you have?")
    await p.until(lambda: p.session.rec.playback_left() > 0.8)
    await asyncio.sleep(0.3)
    p.stt.say("Do you take dogs?")
    await p.until(lambda: len(llm.seen) == 2)
    call = await p.hang_up()
    assert p.media.cleared == 1
    cut = next(x for x in call.transcript if x.get("interrupted"))
    assert cut["text"].endswith("—") and "parking" not in cut["text"]
    assert "They heard only" in llm.seen[1][-1].text
    assert llm.seen[1][:len(llm.seen[0])] == llm.seen[0]  # history is append-only


async def test_opening_notices_cannot_be_talked_over(svc, motel):
    p = Phone(svc, motel, ScriptedLLM({"text": "Yes."}), tts=SilentTTS(0.005))
    await p.until(lambda: p.session._stt_ready)
    p.stt.say("Hello hello?")
    await p.hang_up()
    assert p.media.cleared == 0 and "interrupted" not in p.lines[0]


async def test_noise_does_not_leave_dead_air(svc, motel):
    llm = ScriptedLLM({"text": "We have queen rooms and double queen rooms, with parking."}, {"text": "As I was saying."})
    p = Phone(svc, motel, llm, tts=SilentTTS(0.02))
    await p.say("What rooms?")
    await p.until(lambda: p.session.rec.playback_left() > 0.5)
    p.stt.noise()
    await p.until(lambda: "As I was saying." in p.said())
    assert p.session.tools.caller_turns == 1  # noise can never count as a yes
    await p.hang_up()


async def test_interrupting_during_save_keeps_the_booking(svc, motel):
    class SlowSMS(FakeSMS):
        async def send(self, *a):
            await asyncio.sleep(0.2)
            return await super().send(*a)
    llm = ScriptedLLM({"tools": [("propose_booking", room(motel))]}, {"text": "Right?"},
                      {"tools": [("confirm_booking", {})]}, {"text": "It's booked."})
    p = Phone(svc, motel, llm, sms=SlowSMS())
    await p.say("Two nights")
    await p.say("Yes")
    await asyncio.sleep(0.08)
    p.stt.say("Hello? Are you there?")
    await p.until(lambda: "It's booked." in p.said())
    await p.hang_up()
    assert len(svc.store.bookings()) == 1
    roles = [m.role for m in llm.seen[-1]]
    assert roles[-3:] == ["assistant", "tool", "user"]  # the result was never lost


async def test_hard_time_limit(svc, motel):
    svc.settings.max_call_seconds, svc.settings.wrap_up_seconds = 1.0, 0.7
    llm = ScriptedLLM()
    p = Phone(svc, motel, llm)
    await asyncio.sleep(0.5)
    await p.say("So anyway")
    call = await p.ended(4)
    assert "near its time limit" in llm.seen[0][-1].text
    assert "have to wrap up" in p.said() and call.next_action == "hangup" and call.ai_seconds < 3


async def test_silent_line_is_ended(svc, motel):
    svc.settings.idle_prompt_seconds = 0.3
    call = await Phone(svc, motel, ScriptedLLM()).ended(5)
    assert call.outcome == "dropped" and call.recording_url and call.summary
    assert "still there" in call.transcript[1]["text"] and "let you go" in call.transcript[2]["text"]


async def test_slow_model_gets_a_filler(svc, motel):
    svc.settings.filler_seconds = 0.1
    p = Phone(svc, motel, ScriptedLLM({"text": "Here you go.", "delay": 0.4}))
    await p.say("Price?")
    await p.hang_up()
    assert "One moment, please. Here you go." in p.said()


async def test_every_failure_reaches_a_person(svc, motel):
    class BrokenVoice(SilentTTS):
        async def stream(self, *a):
            raise RuntimeError("voice down")
            yield b""
    model = Phone(svc, motel, ScriptedLLM({"error": True}, summary=None))
    await model.say("Hi")
    refusal = Phone(svc, motel, ScriptedLLM({"text": "", "stop": "refusal"}))
    await refusal.say("Hi")
    ears = Phone(svc, motel, ScriptedLLM())
    await ears.quiet()
    ears.stt.break_down()
    voice = Phone(svc, motel, ScriptedLLM(), tts=BrokenVoice())
    for p in (model, refusal, ears, voice):
        call = await p.ended()
        assert call.next_action == "transfer" and call.error and call.summary and call.recording_url


async def test_stalled_model_times_out(svc, motel):
    svc.settings.llm_timeout_seconds = 0.2
    p = Phone(svc, motel, ScriptedLLM({"text": "late", "delay": 5}))
    await p.say("Hi")
    assert "stopped responding" in (await p.ended()).error


async def test_returning_caller_is_recognised(svc, motel):
    svc.store.remember_caller(motel.id, CALLER, "Maria", "Last booking: request: ground floor.")
    llm = ScriptedLLM()
    p = Phone(svc, motel, llm)
    await p.say("Hi")
    await p.hang_up()
    assert "hear from you again" in p.lines[0]["text"] and "ground floor" in llm.context


async def test_hang_up_mid_reply_still_records(svc, motel):
    p = Phone(svc, motel, ScriptedLLM({"text": "We have several rooms available for you."}), tts=SilentTTS(0.02))
    await p.say("Rooms?")
    p.media.hang_up()
    call = await p.ended()
    assert call.outcome == "info" and call.recording_url and call.summary and call.transcript[1]["text"] == "Rooms?"


async def test_a_false_confirmation_is_caught_and_the_booking_really_saved(svc, motel):
    llm = ScriptedLLM({"tools": [("propose_booking", room(motel))]}, {"text": "Is that right?"},
                      {"text": "Your booking is confirmed. We look forward to seeing you!"},
                      {"tools": [("confirm_booking", {})]}, {"text": "It's saved now."})
    p = Phone(svc, motel, llm)
    await p.say("A queen room for two nights")
    await p.say("Yes")
    await p.hang_up()
    assert len(svc.store.bookings()) == 1
    assert "Not saved yet, booking: " in llm.seen[2][-1].text
    assert "NOT" in llm.seen[3][-1].text


def test_what_counts_as_claiming_a_booking():
    for text in ("You're booked!", "Great. Your booking is confirmed for Tuesday.", "Su reserva está confirmada.",
                 "We look forward to welcoming you."):
        assert claims_saved(text), text
    for text in ("Is that right?", "Would you like me to confirm the booking?", "A table is available at 7 PM.",
                 "So you're all set with parking?"):
        assert not claims_saved(text), text
    assert not claims_saved("We look forward to seeing you!", warm=False)
    assert clean("</think> Sorry.") == "Sorry."
    assert clean("Have a wonderful day! 😊") == "Have a wonderful day!"


async def test_with_a_small_model_the_app_reads_the_booking_back(svc, motel):
    llm = ScriptedLLM({"tools": [("propose_booking", room(motel, special_requests="None", phone=motel.phone_number))]},
                      {"text": "Done."})  # never asks to save; a plain yes is enough
    llm.needs_read_back = True
    p = Phone(svc, motel, llm)
    await p.say("A queen room for two nights")
    await p.say("Yes")
    await p.hang_up()
    assert "Let me read that back: arriving" in p.said() and "under Maria Lopez. Is that right?" in p.said()
    k, = svc.store.bookings()
    assert k.phone == CALLER and k.special_requests == ""  # not the motel's own number, and no "None"


def test_what_counts_as_a_plain_yes():
    assert all(map(plain_yes, ("Yes", "yes, that's right.", "Yep that's right", "S\u00ed, correcto", "Sounds good")))
    assert not any(map(plain_yes, ("No", "Yes, but make it six", "yes at 7 instead", "Yes?", "Right, what about parking?",
                                   "Yes and can you also add a high chair please", "Yesterday")))


async def test_a_request_after_booking_joins_the_same_booking(svc, motel):
    p = Phone(svc, motel, ScriptedLLM(
        {"tools": [("propose_booking", room(motel))]}, {"text": "Is that right?"},
        {"tools": [("confirm_booking", {})]}, {"text": "Saved."},
        {"tools": [("propose_booking", room(motel, special_requests="Peanut allergy"))]}, {"text": "I've added that."}))
    for words in ("A queen room for two nights", "Yes", "Also, a peanut allergy"):
        await p.say(words)
    await p.hang_up()
    k, = svc.store.bookings()
    assert k.special_requests == "Peanut allergy"


async def test_a_small_model_call_ends_after_goodbye_and_never_invents_a_name(svc, motel):
    llm = ScriptedLLM({"tools": [("propose_booking", room(motel, guest_name="Your wife and you"))]},
                      {"text": "What name should I put it under?"}, {"text": "Goodbye!"})
    llm.needs_read_back = True
    p = Phone(svc, motel, llm)
    await p.say("A room for my wife and me")
    await p.say("Never mind, bye")
    await p.ended()  # nobody hung up but the assistant
    assert "What name" in p.said() and "read that back" not in p.said() and not svc.store.bookings()


def test_what_counts_as_goodbye():
    assert all(map(farewell, ("ok thanks, bye", "No, that's all.", "No, gracias, eso es todo", "No thanks")))
    assert not any(map(farewell, ("Is that all?", "No", "Do you have parking?")))


def test_restating_the_booking_is_not_a_special_request():
    assert all(map(NOT_A_REQUEST.fullmatch, ("None", "Please reserve a table for two.", "Table for 4 people", "Mesa para cuatro")))
    assert not any(map(NOT_A_REQUEST.fullmatch, ("Table for two by the window", "Peanut allergy", "Mesa para cuatro en la terraza")))
