"""Messages callers leave become a to-do list for the owner."""
import sqlite3
from datetime import timedelta

import pytest

from app.db import Database, Message, utcnow
from app.providers.llm_practice import _Turn

from .conftest import CALLER, Phone, ScriptedLLM
from .test_web import web  # noqa: F401  (fixture)


async def leave(svc, b, **args):
    """A caller leaves a message; returns the finished call and the texts sent to staff."""
    args = {"name": "Bo", "callback_number": "520-555-0142", "message": "Please call.", **args}
    p = Phone(svc, b, ScriptedLLM({"tools": [("take_message", args)]}, {"text": "Got it."}))
    await p.say("I need to leave a message")
    call = await p.hang_up()
    return call, [body for to, _, body in p.sms.sent if to == b.notify_number]


async def test_urgent_message_is_sorted_and_texted(svc, motel):
    call, texts = await leave(svc, motel, kind="urgent", subject="Leak in 111", message="Water under the sink.")
    m = call.messages[0]
    assert (m.kind, m.subject, m.facts, m.done_at) == ("urgent", "Leak in 111", {}, None)
    assert texts[0].startswith("URGENT. ") and "Water under the sink." in texts[0]


async def test_group_facts_are_kept_and_blanks_dropped(svc, motel):
    call, texts = await leave(svc, motel, kind="group", group_size=30, group_when="January")
    assert call.messages[0].facts == {"size": 30, "when": "January"} and texts[0].startswith("Group inquiry. ")


async def test_plain_message_still_works_without_the_new_fields(svc, motel):
    call, texts = await leave(svc, motel, group_size=4)
    assert call.messages[0].kind == "message" and call.messages[0].facts == {}
    assert texts[0].startswith("Phone message from Bo")


@pytest.mark.parametrize("said,saved", [("the number I'm on", CALLER), ("555-0142", "555-0142"),
                                        ("(520) 555-0177", "+15205550177")])
async def test_callback_number(svc, motel, said, saved):
    call, _ = await leave(svc, motel, callback_number=said)
    assert call.messages[0].callback_number == saved


def add(svc, b, sid, **kw):
    c = svc.store.open_call(b, sid, CALLER)[0]
    m = Message(business_id=b.id, call_id=c.id, name="Bo", callback_number=CALLER, body="Hi", **kw)
    svc.store.save_message(m)
    return m


def test_api_lists_by_urgency_and_marks_done(web, svc, motel, restaurant):  # noqa: F811
    now = utcnow()
    plain = add(svc, motel, "a", created_at=now)
    urgent = add(svc, motel, "b", kind="urgent", created_at=now - timedelta(hours=2))
    group = add(svc, motel, "c", kind="group", created_at=now - timedelta(hours=1))
    add(svc, motel, "d", done_at=now - timedelta(days=60))  # finished long ago: left out
    add(svc, restaurant, "e")
    assert web.get("/api/follow-ups?business=example-motel").status_code == 401
    assert web.post(f"/api/follow-ups/{plain.id}", json={"done": True}).status_code == 401
    assert web.get(f"/api/calls/{plain.call_id}").status_code == 401
    assert web.get(f"/api/calls/{plain.call_id}/recording").status_code == 401
    assert web.post("/api/login", json={"password": "nope"}).status_code == 401
    assert web.post("/api/login", json={"password": "test-password"}).status_code == 200

    def rows():
        return web.get("/api/follow-ups?business=example-motel").json()
    assert [r["id"] for r in rows()] == [urgent.id, group.id, plain.id]
    assert rows()[0]["phone"] == CALLER and rows()[0]["test"] is False

    url = f"/api/follow-ups/{urgent.id}"
    assert web.post(url, json={"done": True}).status_code == 200
    first = svc.store.call(urgent.call_id).messages[0].done_at
    web.post(url, json={"done": True})
    assert svc.store.call(urgent.call_id).messages[0].done_at == first and rows()[0]["done"] is True
    web.post(url, json={"done": False})
    assert rows()[0]["done"] is False
    assert web.post("/api/follow-ups/nope", json={"done": True}).status_code == 404
    assert web.get(f"/api/calls/{plain.call_id}").json()["caller"] == CALLER
    assert web.get("/api/calls/nope").status_code == 404


def test_api_shares_the_password_lockout(web):  # noqa: F811
    for _ in range(5):
        web.post("/api/login", json={"password": "nope"})
    assert web.post("/api/login", json={"password": "test-password"}).status_code == 429
    assert web.post("/login", data={"password": "test-password"}).status_code == 429


@pytest.mark.parametrize("said,kind,size", [
    ("Water is leaking in room 4", "urgent", None), ("Hay una fuga en el baño", "urgent", None),
    ("Catering for 30 people in January", "group", 30), ("A work crew of 4 guests", "group", 4),
    ("I left my jacket", None, None)])
def test_practice_mode_sorts_messages(said, kind, size):
    found = _Turn._sort_message(said.lower())
    assert found.get("kind") == kind and found.get("group_size") == size


def test_older_local_file_gets_the_new_columns(tmp_path):
    path = tmp_path / "old.db"
    with sqlite3.connect(path) as c:
        c.execute("CREATE TABLE messages (id VARCHAR(32) PRIMARY KEY, business_id VARCHAR(32), call_id VARCHAR(32), "
                  "name VARCHAR(200), callback_number VARCHAR(40), body TEXT, created_at DATETIME)")
        c.execute("INSERT INTO messages VALUES ('m1','b','c','Bo','x','Hello','2026-12-01 10:00:00')")
    c.close()
    db = Database(f"sqlite:///{path.as_posix()}")
    for _ in range(2):  # starting again changes nothing
        db.create_tables()
    with db.session() as s:
        m = s.get(Message, "m1")
    assert (m.body, m.kind, m.subject, m.facts, m.done_at) == ("Hello", "message", "", {}, None)
    db.engine.dispose()
