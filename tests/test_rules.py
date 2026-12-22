"""Booking rules, hours, onboarding validation, sentence splitting."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import pytest
import yaml

from app.agent.speech import Sentences
from app.business import BusinessConfig, is_open_at
from app.config import ROOT
from app.db import Booking
from app.store import BookingError, check_booking, normalize_phone

from .conftest import PG_URL, local_day, next_weekday


def table(b, call, date, time="19:00", size=4):
    return Booking(business_id=b.id, call_id=call.id, guest_name="A", date=date, time=time,
                   party_size_or_nights=size, status="confirmed")


@pytest.fixture
def call(svc, restaurant):
    return svc.store.open_call(restaurant, "CA1", "")[0]


@pytest.mark.parametrize("change,why", [
    ({"size": 9}, "staff"), ({"size": 0}, "at least 1"), ({"time": ""}, "time is required"),
    ({"time": "21:30"}, "too close to closing"), ({"time": "09:00"}, "Closed"), ({"days": -3}, "past"),
    ({"days": 90}, "days ahead"), ({"weekday": 0}, "Closed")])
def test_rejects(restaurant, call, change, why):
    d = next_weekday(restaurant, change.get("weekday", 1))
    if "days" in change:
        d = local_day(restaurant, change["days"])
    k = table(restaurant, call, d, change.get("time", "19:00"), change.get("size", 4))
    now = datetime.combine(local_day(restaurant, 0), datetime.min.time())
    with pytest.raises(BookingError, match=why):
        check_booking(restaurant, k, now)


def test_restaurant_capacity_is_per_seating_window(svc, restaurant, call):
    d = next_weekday(restaurant, 4)
    for _ in range(3):
        svc.store.save_booking(restaurant, table(restaurant, call, d, size=8))
    svc.store.save_booking(restaurant, table(restaurant, call, d, size=6))  # exactly 30
    with pytest.raises(BookingError, match="No space"):
        svc.store.save_booking(restaurant, table(restaurant, call, d, "20:00", 1))
    svc.store.save_booking(restaurant, table(restaurant, call, d, "20:30", 8))  # next seating


def test_motel_capacity_counts_every_night(svc, motel):
    c = svc.store.open_call(motel, "CA2", "")[0]
    d = local_day(motel, 10)
    for _ in range(3):
        svc.store.save_booking(motel, table(motel, c, d, "", 3))
    with pytest.raises(BookingError, match=str(d + timedelta(days=2))):
        svc.store.save_booking(motel, table(motel, c, d + timedelta(days=2), "", 1))
    with pytest.raises(BookingError):
        svc.store.save_booking(motel, table(motel, c, d - timedelta(days=1), "", 2))
    svc.store.save_booking(motel, table(motel, c, d + timedelta(days=3), "", 1))  # checkout day is free
    first = svc.store.bookings()[0]
    svc.store.update_booking(first.id, status="cancelled")
    svc.store.save_booking(motel, table(motel, c, d, "", 1))  # cancelling frees the room


@pytest.mark.skipif(not PG_URL, reason="row locks need PostgreSQL")
def test_simultaneous_calls_cannot_take_the_last_room(svc, motel):
    c = svc.store.open_call(motel, "CA3", "")[0]
    d = local_day(motel, 10)

    def book(_):
        try:
            return bool(svc.store.save_booking(motel, table(motel, c, d, "", 1)))
        except BookingError:
            return False

    with ThreadPoolExecutor(10) as pool:
        assert sum(pool.map(book, range(10))) == 3  # the example motel holds 3 rooms


def test_bad_onboarding_files_get_a_plain_message(svc, tmp_path, monkeypatch):
    from app import cli
    monkeypatch.setattr(cli, "get_settings", lambda: svc.settings)
    good = (ROOT / "businesses" / "example-motel.yaml").read_text(encoding="utf-8")
    bad = tmp_path / "bad.yaml"
    for text, message in [(good.replace("America/Phoenix", "Mars"), "unknown time zone"),
                          ("slug: [", "not valid YAML"), (None, "no such file")]:
        bad.write_text(text, encoding="utf-8") if text else bad.unlink()
        with pytest.raises(SystemExit, match=message):
            cli.load([str(bad)])


def test_hours_past_midnight(restaurant):
    restaurant.hours = {**restaurant.hours, "fri": ["18:00-02:00"], "sat": []}
    sat = next_weekday(restaurant, 5)
    assert is_open_at(restaurant, datetime.combine(sat, datetime.strptime("01:30", "%H:%M").time()))
    assert not is_open_at(restaurant, datetime.combine(sat, datetime.strptime("02:00", "%H:%M").time()))


def test_onboarding_catches_transfer_loops_and_typos():
    good = yaml.safe_load((ROOT / "businesses" / "example-motel.yaml").read_text(encoding="utf-8"))
    BusinessConfig(**good)
    for bad in ({"forward_to_human_number": good["phone_number"]}, {"forward_to_human_number": good["agent_number"]},
                {"phone_number": "520-555-0100"}, {"timezone": "Arizona"}, {"hours": {"mon": "closed"}}, {"voise": "x"}):
        with pytest.raises(Exception):
            BusinessConfig(**{**good, **bad})


def test_phone_numbers():
    assert normalize_phone("(520) 555-0142") == normalize_phone("+15205550142") == "+15205550142"
    assert [normalize_phone(x) for x in ("anonymous", "+266696687", "555", "", None)] == [""] * 5


def test_sentences_stream_and_clean():
    s = Sentences()
    got = [x for piece in ["Check-in is 3 p.", "m. on Main St. today", ". Do you want", " **parking**? Yes"] for x in s.feed(piece)]
    assert got == ["Check-in is 3 p.m. on Main St. today.", "Do you want parking?"] and s.flush() == "Yes"


def test_abandoned_calls_are_closed(svc, restaurant, call):
    assert svc.store.close_abandoned(timedelta(0)) == 1
    c = svc.store.call(call.id)
    assert c.outcome == "dropped" and c.summary and c.ended_at


@pytest.mark.skipif(not PG_URL, reason="migrations run on PostgreSQL")
def test_migrations_match_the_models(svc):
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext

    from app.db import Base
    with svc.db.engine.connect() as c:
        assert compare_metadata(MigrationContext.configure(c, opts={"compare_type": True}), Base.metadata) == []
