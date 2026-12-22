"""Practice mode: the free rule-based stand-in used by the simulator."""
import pytest

from app.providers.factory import ConfigError
from app.providers.llm_practice import PracticeLLM

from .conftest import CALLER, Phone, local_day, next_weekday


async def talk(svc, b, *lines):
    call = svc.store.open_call(b, "sim-1", CALLER, 0, True)[0]
    p = Phone(svc, b, PracticeLLM(), call=call)
    for line in lines:
        await p.say(line)
    if p.session.tools.exit is None:
        await p.quiet()
    if not p.task.done() and not p.session.tools.exit:
        p.media.hang_up()
    return p, await p.ended()


async def test_motel_booking_with_a_question_and_a_change(svc, motel):
    p, c = await talk(svc, motel, "Hi, I need a room for tomorrow", "Do you allow dogs?", "two nights", "2", "the queen",
                      "Maria Lopez", "No, make it three nights", "Yes that's right", "No thanks, bye")
    assert "two dogs" in p.said() and "3 nights" in p.said()
    k = c.bookings[0]
    assert (k.guest_name, k.party_size_or_nights, k.guests, k.room_type) == ("Maria Lopez", 3, 2, "Queen room")
    assert k.date == local_day(motel, 1) and c.outcome == "booked" and c.cost_usd == 0


async def test_spanish_restaurant_booking(svc, restaurant):
    p, c = await talk(svc, restaurant, "Hola, quiero una mesa para cuatro el viernes", "a las 7", "José Ramírez",
                      "Sí, es correcto", "No, gracias, adiós")
    k = c.bookings[0]
    assert (k.guest_name, k.party_size_or_nights, k.time) == ("José Ramírez", 4, "19:00")
    assert k.date.weekday() == 4 and c.language == "es" and "¿Es correcto?" in p.said()


async def test_unknown_question_becomes_a_message(svc, motel):
    p, c = await talk(svc, motel, "Do you have a swimming pool?", "Please take a message", "Tom Baker", "Is there a pool?",
                      "this number", "no thanks bye")
    assert "don't have that information" in p.said() and c.messages[0].name == "Tom Baker"


async def test_closed_day_is_refused_then_rebooked(svc, restaurant):
    monday = next_weekday(restaurant, 0)
    p, c = await talk(svc, restaurant, f"Book a table for two on {monday:%B} {monday.day} at 7 pm", "Al",
                      "Tuesday", "7 pm", "yes", "no bye")
    assert "can't book that" in p.said() and c.bookings[0].date.weekday() == 1


async def test_asking_for_a_person_transfers(svc, motel):
    _, c = await talk(svc, motel, "I want to talk to a manager")
    assert c.outcome == "transferred"


def test_practice_mode_never_answers_a_real_call(svc, motel):
    svc.settings.llm_provider = "practice"
    call = svc.store.open_call(motel, "CA9", CALLER)[0]
    with pytest.raises(ConfigError, match="real calls"):
        svc.session(motel, call, None)
