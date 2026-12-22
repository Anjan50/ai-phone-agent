"""The owner app's API on real data: settings, bookings, live calls, guests, questions, orders, deleting data."""
import datetime as dt
import time

import pytest
from sqlalchemy import text

from app.business import knowledge_text, load_business, render_system_prompt, topics
from app.config import ROOT
from app.db import Booking, Database, Order, utcnow
from app.providers.llm_practice import PracticeLLM

from .conftest import CALLER, Phone, ScriptedLLM, local_day, next_weekday
from .test_accounts import sign_in
from .test_web import twilio, web  # noqa: F401  (fixture)

# ruff: noqa: F811
OTHER = "+15205550143"


def ok(r):
    assert r.status_code == 200, r.text
    return r.json()


def save(web, b, **parts):
    return web.post(f"/api/settings?business={b.id}", json=parts)


def done_call(svc, b, sid="c1", caller=CALLER, **values):
    c = svc.store.open_call(b, sid, caller)[0]
    svc.store.update_call(c.id, **{"ended_at": utcnow(), "outcome": "info", "ai_seconds": 30.0,
                                   "transcript": [{"role": "caller", "text": "Hi", "t": 1, "lang": "en"}], **values})
    svc.store.remember_caller(b.id, caller, "Bo")
    return svc.store.call(c.id)


def dinner(b, **values):
    return {"guest": "Kim", "phone": "520 555 0177", "date": next_weekday(b, 4).isoformat(), "time": "19:00", "size": 4, **values}


# ---- Who may see what ----

def test_every_route_is_closed_to_others(web, svc, motel, restaurant):
    c = done_call(svc, restaurant)
    guest = svc.store.caller(restaurant.id, CALLER)
    svc.store.note_gap(restaurant.id, "Do you have high chairs?", "en")
    gap = svc.store.gaps(restaurant.id)[0]
    o = svc.store.save_order(Order(business_id=restaurant.id, name="Al", items=[], date=local_day(restaurant, 0), time="18:00"))
    k = svc.store.add_booking(restaurant, Booking(business_id=restaurant.id, guest_name="A", phone="", party_size_or_nights=2,
                                                  date=next_weekday(restaurant, 4), time="18:00", status="confirmed"), "")
    q = f"?business={restaurant.id}"
    gets = [f"/api/{p}{q}" for p in ("calls", "live", "bookings", "settings", "guests", "insights", "orders")]
    gets.append(f"/api/test-calls/{c.id}")
    posts = [(f"/api/settings{q}", {}), (f"/api/bookings{q}", dinner(restaurant)), (f"/api/test-calls{q}", None),
             (f"/api/gaps/{gap.id}/close{q}", None), (f"/api/orders/{o.id}{q}", {"stage": "ready"}),
             (f"/api/bookings/{k.id}", {"cancel": True}), (f"/api/calls/{c.id}/delete", None),
             (f"/api/calls/{c.id}/assist", {"text": "x"}), (f"/api/calls/{c.id}/take-over", None),
             (f"/api/test-calls/{c.id}/say", {"text": "x"}), (f"/api/test-calls/{c.id}/end", None),
             (f"/api/guests/{guest.id}", {"notes": "x"}), (f"/api/guests/{guest.id}/forget", None)]

    def codes():
        return {web.get(u).status_code for u in gets} | {web.post(u, json=j).status_code for u, j in posts}
    assert codes() == {401}
    sign_in(web, svc, motel)
    assert codes() == {404}
    # Someone else's item can't be reached through a business of one's own either.
    mine = f"?business={motel.id}"
    assert web.post(f"/api/gaps/{gap.id}/close{mine}").status_code == 404
    assert web.post(f"/api/orders/{o.id}{mine}", json={"stage": "ready"}).status_code == 404
    assert svc.store.call(c.id) and svc.store.booking(k.id).status == "confirmed" and svc.store.gaps(restaurant.id)


# ---- Settings ----

def test_settings_survive_a_round_trip_and_the_next_release(web, svc, restaurant):
    sign_in(web, svc, restaurant)
    before = ok(web.get(f"/api/settings?business={restaurant.id}"))
    parts = {k: before[k] for k in ("profile", "hours", "knowledge", "voice", "handling", "disclosure", "spots", "offers", "menu")}
    after = ok(save(web, restaurant, **parts))
    assert after == before | {"handling": after["handling"]}
    b = svc.store.business(restaurant.id)
    for f in ("hours", "ai_disclosure", "recording_notice", "forward_to_human_number", "staff_ring_by", "booking", "agent_number"):
        assert getattr(b, f) == getattr(restaurant, f), f

    before["profile"]["name"] = "Casa Verde Two"
    ok(save(web, restaurant, profile=before["profile"]))
    path = ROOT / "businesses" / "example-restaurant.yaml"
    assert load_business(svc.db, path, replace=False).name == "Casa Verde Two"  # what a release does
    assert load_business(svc.db, path).name == "Casa Verde"
    assert load_business(svc.db, path, replace=False).edited_at is None


@pytest.mark.parametrize("part, message", [
    ({"handling": {"mode": "staff-first", "ringDelay": 15, "transferNumber": "555", "maxMinutes": 5}}, "10 digits"),
    ({"handling": {"mode": "staff-first", "ringDelay": 15, "transferNumber": "+12105550100", "maxMinutes": 5}}, "different line"),
    ({"handling": {"mode": "staff-first", "ringDelay": 15, "transferNumber": "", "maxMinutes": 5}}, "number staff answer"),
    ({"knowledge": []}, "at least one topic"),
    ({"spots": [{"name": "1", "seats": 2}, {"name": "1", "seats": 4}]}, "twice"),
    ({"menu": [{"name": "Tacos", "price": -1}]}, "greater than or equal"),
])
def test_bad_settings_are_explained_and_change_nothing(web, svc, restaurant, part, message):
    sign_in(web, svc, restaurant)
    r = save(web, restaurant, **part)
    assert r.status_code == 422 and message in r.json()["error"], r.text
    assert svc.store.business(restaurant.id).edited_at is None


def test_open_all_day_and_past_midnight(web, svc, restaurant):
    sign_in(web, svc, restaurant)
    hours = ok(web.get(f"/api/settings?business={restaurant.id}"))["hours"]
    hours[0] |= {"closed": False, "open": "00:00", "close": "00:00"}
    hours[1] |= {"closed": False, "open": "18:00", "close": "02:00", "more": [{"open": "11:00", "close": "14:00"}]}
    assert ok(save(web, restaurant, hours=hours))["hours"] == hours
    b = svc.store.business(restaurant.id)
    assert (b.hours["mon"], b.hours["tue"]) == (["00:00-24:00"], ["18:00-02:00", "11:00-14:00"])


def test_an_owner_cannot_change_the_agents_own_number(web, svc, restaurant):
    sign_in(web, svc, restaurant)
    ok(web.post(f"/api/settings?business={restaurant.id}", json={"agent_number": OTHER, "slug": "x", "menu": []}))
    b = svc.store.business(restaurant.id)
    assert (b.agent_number, b.slug) == (restaurant.agent_number, restaurant.slug)


def test_knowledge_topics_keep_every_fact(restaurant, motel):
    for b in (restaurant, motel):
        again = topics(knowledge_text(topics(b.knowledge)))
        assert again == topics(b.knowledge)
        facts = [x.strip().removeprefix("- ") for x in b.knowledge.splitlines() if x.strip().startswith("-")]
        assert facts and all(any(f in t["detail"] for t in again) for f in facts)


def test_settings_reach_the_assistant(web, svc, restaurant):
    sign_in(web, svc, restaurant)
    ok(save(web, restaurant, knowledge=[{"title": "Dogs", "detail": "Welcome on the patio"}],
            offers=[{"id": "1", "title": "Flan", "when": "A birthday", "says": "Add a flan?", "price": 7, "on": True},
                    {"id": "2", "title": "Off", "when": "Never", "says": "Hidden offer", "price": 0, "on": False}],
            voice={"voiceId": "", "defaultLanguage": "en", "spanish": False}))
    prompt = render_system_prompt(svc.store.business(restaurant.id))
    assert "Welcome on the patio" in prompt and "Add a flan?" in prompt and "$7" in prompt and "only English" in prompt
    assert "Hidden offer" not in prompt and "PICKUP MENU" not in prompt


# ---- Tables and rooms ----

def test_bookings_get_tables_and_run_out(web, svc, restaurant):
    sign_in(web, svc, restaurant)
    ok(save(web, restaurant, spots=[{"name": "A", "seats": 2}, {"name": "B", "seats": 4}]))
    url = f"/api/bookings?business={restaurant.id}"
    first = ok(web.post(url, json=dinner(restaurant, size=2)))
    assert first["spot"] == "A" and first["callId"] is None and first["phone"] == "+15205550177"
    second = ok(web.post(url, json=dinner(restaurant, size=2)))
    assert second["spot"] == "B"
    assert web.post(url, json=dinner(restaurant, size=2)).status_code == 409
    assert web.post(url, json=dinner(restaurant, spot="A")).status_code == 409
    assert ok(web.post(url, json=dinner(restaurant, size=2, time="21:00")))["spot"] == "A"
    assert ok(web.post(url, json=dinner(restaurant, size=12, time="14:00")))["spot"] == ""  # too big for any table
    assert web.post(f"/api/bookings/{second['id']}", json={"spot": "A"}).status_code == 409
    ok(web.post(f"/api/bookings/{first['id']}", json={"cancel": True}))
    ok(web.post(f"/api/bookings/{second['id']}", json={"spot": "A"}))
    listed = ok(web.get(url))
    assert len(listed) == 3 and {k["id"]: k["spot"] for k in listed}[second["id"]] == "A"


def test_adding_tables_later_seats_the_bookings_already_made(web, svc, restaurant):
    sign_in(web, svc, restaurant)
    url = f"/api/bookings?business={restaurant.id}"
    ids = [ok(web.post(url, json=dinner(restaurant, size=2)))["id"] for _ in range(2)]
    ok(save(web, restaurant, spots=[{"name": "A", "seats": 2}, {"name": "B", "seats": 2}]))
    assert {svc.store.booking(i).spot for i in ids} == {"A", "B"}


def test_rooms_match_their_type_and_nights(web, svc, motel):
    sign_in(web, svc, motel)
    ok(save(web, motel, spots=[{"name": "101", "seats": 2, "kind": "Queen"}, {"name": "102", "seats": 2, "kind": "King"}]))
    url, day = f"/api/bookings?business={motel.id}", local_day(motel, 3)
    stay = {"guest": "Kim", "size": 2, "guests": 2, "roomType": "King room"}
    assert ok(web.post(url, json=stay | {"date": day.isoformat()}))["spot"] == "102"
    assert web.post(url, json=stay | {"date": (day + dt.timedelta(1)).isoformat()}).status_code == 409
    assert ok(web.post(url, json=stay | {"date": (day + dt.timedelta(2)).isoformat()}))["spot"] == "102"  # after they leave


# ---- Calls in progress ----

async def test_owner_can_follow_help_and_take_a_call(svc, motel):
    p = Phone(svc, motel, ScriptedLLM({"text": "Let me check."}, {"text": "Yes, we have one."}))
    await p.say("Do you have a crib?")
    await p.quiet()
    s = svc.sessions[p.record.id]
    s.assist("There is a crib in room 104")
    await p.say("Hello?")
    await p.quiet()
    assert "room 104" in p.llm.seen[-1][-1].text and p.lines[-3]["role"] == "staff"
    assert s.take_over() and not s.take_over()
    call = await p.ended()
    assert call.outcome == "transferred" and call.next_action == "transfer" and p.record.id not in svc.sessions


def wait(check, seconds=8):
    end = time.monotonic() + seconds
    while not (x := check()):
        assert time.monotonic() < end, "timed out"
        time.sleep(0.05)
    return x


def test_typed_test_call(web, svc, motel):
    svc._shared["llm"] = PracticeLLM()
    sign_in(web, svc, motel)
    call_id = ok(web.post(f"/api/test-calls?business={motel.id}"))["id"]
    url = f"/api/test-calls/{call_id}"
    wait(lambda: ok(web.get(url))["lines"])
    ok(web.post(f"{url}/say", json={"text": "What time is check-in?"}))
    wait(lambda: len(ok(web.get(url))["lines"]) >= 3)
    live = ok(web.get(f"/api/live?business={motel.id}"))
    assert [c["id"] for c in live] == [call_id] and live[0]["test"]
    ok(web.post(f"{url}/end"))
    wait(lambda: ok(web.get(url))["over"])
    assert web.post(f"{url}/say", json={"text": "Hi"}).status_code == 409
    assert ok(web.get(f"/api/live?business={motel.id}")) == []
    assert ok(web.get(f"/api/calls?business={motel.id}"))[0]["test"]
    assert ok(web.get(f"/api/insights?business={motel.id}"))["calls"] == 0  # tests don't count
    assert not svc.store.call(call_id).recording_url  # nothing was spoken


# ---- Guests, questions, insights ----

def test_guest_notes_and_staff_first(web, svc, motel):
    sign_in(web, svc, motel)
    done_call(svc, motel)
    g = ok(web.get(f"/api/guests?business={motel.id}"))[0]
    assert g["name"] == "Bo" and not g["staffFirst"]
    assert "<Dial" not in twilio(web, "/twilio/voice", CallSid="CA10").text
    ok(web.post(f"/api/guests/{g['id']}", json={"notes": "Likes room 4", "staffFirst": True}))
    assert "<Dial" in twilio(web, "/twilio/voice", CallSid="CA11").text
    assert "<Dial" not in twilio(web, "/twilio/voice", CallSid="CA12", From=OTHER).text


async def test_agent_sees_the_owners_note(svc, motel):
    svc.store.remember_caller(motel.id, CALLER, "Bo")
    svc.store.update_caller(svc.store.caller(motel.id, CALLER).id, owner_notes="Hard of hearing")
    p = Phone(svc, motel, ScriptedLLM())
    await p.say("Hi")
    await p.hang_up()
    assert "Hard of hearing" in p.llm.context


async def test_unanswered_questions_are_counted(svc, restaurant):
    ask = {"text": "I don't have that information.", "tools": [("note_question", {"question": "Do you have high chairs?"})]}
    for _ in range(2):
        p = Phone(svc, restaurant, ScriptedLLM(ask))
        await p.say("Do you have high chairs?")
        await p.hang_up()
        assert len(p.llm.seen) == 1  # it already answered, so no second reply
    assert [(g.question, g.asked) for g in svc.store.gaps(restaurant.id)] == [("Do you have high chairs?", 2)]


def test_insights_count_the_week(web, svc, restaurant):
    sign_in(web, svc, restaurant)
    done_call(svc, restaurant)
    done_call(svc, restaurant, "c2", ai_seconds=0.0, outcome="transferred")  # staff picked up themselves
    old = done_call(svc, restaurant, "c3")
    svc.store.update_call(old.id, started_at=utcnow() - dt.timedelta(days=10))
    svc.store.note_gap(restaurant.id, "Do you sell gift cards?", "en")
    x = ok(web.get(f"/api/insights?business={restaurant.id}"))
    assert (x["calls"], x["saved"], x["seconds"]) == (2, 1, 30) and sum(map(sum, x["busy"]["rows"])) == 3
    ok(web.post(f"/api/gaps/{x['gaps'][0]['id']}/close?business={restaurant.id}"))
    assert ok(web.get(f"/api/insights?business={restaurant.id}"))["gaps"] == []


# ---- Pickup orders ----

@pytest.fixture
def takeout(svc, restaurant):
    return svc.store.save_settings(restaurant.id, {
        "menu": [{"name": "Carne asada plate", "price": 22}, {"name": "Street tacos", "price": 4.5}],
        "hours": {d: ["00:00-24:00"] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}}, local_day(restaurant, 0))


ORDER = {"name": "Al", "pickup_time": "23:59", "items": [{"name": "street tacos", "quantity": 2, "note": "no onion"}]}


@pytest.fixture
def early(monkeypatch):
    """Noon, so a pickup later today is always possible."""
    class Noon(dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return dt.datetime.combine(dt.datetime.now(tz).date(), dt.time(12), tz)
    fake = type("m", (), {n: getattr(dt, n) for n in ("date", "time", "timedelta")} | {"datetime": Noon})
    monkeypatch.setattr("app.agent.tools.dt", fake)


async def test_order_needs_a_yes_and_reaches_the_kitchen(svc, takeout, early):
    p = Phone(svc, takeout, ScriptedLLM(
        {"tools": [("propose_order", ORDER), ("confirm_order", {})]}, {"text": "Two street tacos, right?"},
        {"tools": [("confirm_order", {})]}, {"text": "See you soon."}))
    await p.say("Two tacos please")
    await p.quiet()
    assert svc.store.orders(takeout.id, local_day(takeout, 0)) == []  # confirming in the same breath is refused
    await p.say("Yes")
    call = await p.hang_up()
    (o,) = svc.store.orders(takeout.id, local_day(takeout, 0))
    assert (o.number, o.items[0]["name"], o.items[0]["price"], call.outcome) == (101, "Street tacos", 4.5, "ordered")
    assert any("order 101" in body and "$9" in body for _, _, body in p.sms.sent)


@pytest.mark.parametrize("change, reply", [({"items": [{"name": "Lobster"}]}, "Not on the pickup menu"),
                                           ({"pickup_time": "12:05"}, "Too soon")])
async def test_orders_that_cannot_be_made(svc, takeout, early, change, reply):
    p = Phone(svc, takeout, ScriptedLLM({"tools": [("propose_order", ORDER | change)]}))
    await p.say("An order please")
    await p.hang_up()
    assert reply in p.said("tool")


def test_no_menu_means_no_order_tools(svc, restaurant, motel):
    from app.agent.tools import tool_specs
    names = lambda b: {t["name"] for t in tool_specs(b)}  # noqa: E731
    assert "propose_order" not in names(restaurant) | names(motel)
    restaurant.menu = [{"name": "Tacos", "price": 4}]
    assert {"propose_order", "confirm_order"} <= names(restaurant)


async def test_practice_mode_takes_an_order(svc, takeout, early):
    p = Phone(svc, takeout, PracticeLLM())
    for words in ("I'd like to order two street tacos for pickup", "11:30 pm", "Alma", "yes"):
        await p.say(words)
    await p.hang_up()
    (o,) = svc.store.orders(takeout.id, local_day(takeout, 0))
    assert (o.name, o.time, o.items[0]["qty"]) == ("Alma", "23:30", 2)


def test_order_board(web, svc, takeout):
    sign_in(web, svc, takeout)
    o = svc.store.save_order(Order(business_id=takeout.id, name="Al", items=[], date=local_day(takeout, 0), time="18:00"))
    url = f"/api/orders?business={takeout.id}"
    assert ok(web.get(url))[0]["stage"] == "new"
    ok(web.post(f"/api/orders/{o.id}?business={takeout.id}", json={"stage": "ready"}))
    assert ok(web.get(url))[0]["stage"] == "ready"
    ok(web.post(f"/api/orders/{o.id}?business={takeout.id}", json={"stage": "collected"}))
    assert ok(web.get(url)) == []


# ---- Deleting ----

def with_recording(svc, b, sid, caller=CALLER, **values):
    url = svc.recordings.save(sid, b"RIFF" + sid.encode())
    return done_call(svc, b, sid, caller, recording_url=url, **values)


def gone(svc, url):
    with pytest.raises(FileNotFoundError):
        svc.recordings.load(url)
    return True


def test_deleting_a_call_removes_the_recording_but_not_the_booking(web, svc, motel):
    sign_in(web, svc, motel)
    c = with_recording(svc, motel, "r1")
    k = Booking(business_id=motel.id, call_id=c.id, guest_name="Bo", phone=CALLER, party_size_or_nights=1,
                date=local_day(motel, 3), status="confirmed")
    svc.store.add_booking(motel, k, "")
    ok(web.post(f"/api/calls/{c.id}/delete"))
    assert gone(svc, c.recording_url) and svc.store.call(c.id) is None and svc.store.booking(k.id).call_id is None


def test_forgetting_a_guest(web, svc, motel):
    sign_in(web, svc, motel)
    c, other = with_recording(svc, motel, "r1"), with_recording(svc, motel, "r2", OTHER)
    for days in (-5, 5):
        svc.store.add_booking(motel, Booking(business_id=motel.id, guest_name="Bo", phone=CALLER, party_size_or_nights=1,
                                             date=local_day(motel, days), status="confirmed"), "")
    ok(web.post(f"/api/guests/{svc.store.caller(motel.id, CALLER).id}/forget"))
    assert gone(svc, c.recording_url) and svc.store.call(c.id) is None and svc.store.caller(motel.id, CALLER) is None
    assert [k.date for k in svc.store.bookings(motel.id)] == [local_day(motel, 5)]  # the stay ahead is still needed
    assert svc.store.call(other.id) and svc.recordings.load(other.recording_url)


def test_old_recordings_are_wiped(svc, motel, restaurant):
    old, new = with_recording(svc, motel, "r1"), with_recording(svc, motel, "r2")
    keep = with_recording(svc, restaurant, "r3")  # this one keeps everything
    for c in (old, keep):
        svc.store.update_call(c.id, ended_at=utcnow() - dt.timedelta(days=31), summary="Asked about pets.")
    svc.store.save_settings(motel.id, {"keep_days": 30}, local_day(motel, 0))
    assert (svc.wipe_expired(), svc.wipe_expired()) == (1, 0)
    c = svc.store.call(old.id)
    assert gone(svc, old.recording_url) and c.transcript == [] and c.summary == "Asked about pets."
    assert svc.recordings.load(new.recording_url) and svc.recordings.load(keep.recording_url)


async def test_recording_can_be_switched_off(svc, motel):
    b = svc.store.save_settings(motel.id, {"record_calls": False, "max_minutes": 9}, local_day(motel, 0))
    p = Phone(svc, b, ScriptedLLM())
    assert p.session.max_seconds == 540
    await p.say("Hi")
    call = await p.hang_up()
    assert call.recording_url == "" and call.transcript and call.error == ""


# ---- Older local databases ----

def test_an_older_sqlite_file_is_brought_up_to_date(tmp_path):
    url = f"sqlite:///{(tmp_path / 'old.db').as_posix()}"
    db = Database(url)
    db.create_tables()
    with db.engine.begin() as c:
        c.execute(text("DROP TABLE bookings"))
        c.execute(text("CREATE TABLE bookings (id VARCHAR(32) PRIMARY KEY, business_id VARCHAR(32) NOT NULL, call_id VARCHAR(32)"
                       " NOT NULL, guest_name VARCHAR(100), phone VARCHAR(20), party_size_or_nights INTEGER, date DATE, time"
                       " VARCHAR(5), guests INTEGER, room_type VARCHAR(100), special_requests TEXT, status VARCHAR(20),"
                       " sms_status VARCHAR(200), created_at DATETIME)"))
        c.execute(text("INSERT INTO bookings VALUES ('k','b','c','Bo','',2,'2026-01-02','18:00',NULL,'','','confirmed','','2026-01-01 10:00:00')"))
        c.execute(text("ALTER TABLE businesses DROP COLUMN menu"))
    db.engine.dispose()
    db = Database(url)
    db.create_tables()
    db.create_tables()  # and starting again changes nothing
    with db.session() as s:
        k = s.get(Booking, "k")
        assert (k.guest_name, k.spot, k.call_id) == ("Bo", "", "c")
        k.call_id = None
    db.engine.dispose()
