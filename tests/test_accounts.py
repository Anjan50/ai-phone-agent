"""Owner sign-in: who gets in, what they can see, and what ends a session."""
import re
from datetime import timedelta

import pytest

from app.accounts import Accounts
from app.db import Message, User, utcnow

from .conftest import CALLER
from .test_web import web  # noqa: F401  (fixture)

PASSWORD = "river-stone-42"


def account(svc, *businesses, email="ana@example.com"):
    accounts = Accounts(svc.db)
    user = accounts.save(email, "Ana", [b.id for b in businesses])
    return accounts, user


def sign_in(web, svc, *businesses):  # noqa: F811
    accounts, user = account(svc, *businesses)
    assert web.post("/api/password", json={"token": accounts.new_link(user.id), "password": PASSWORD}).status_code == 200
    return accounts, user


def login(web, password=PASSWORD, email="ana@example.com"):  # noqa: F811
    return web.post("/api/login", json={"email": email, "password": password}).status_code


def message(svc, b, sid):
    c = svc.store.open_call(b, sid, CALLER)[0]
    m = Message(business_id=b.id, call_id=c.id, name="Bo", callback_number=CALLER, body="Hi")
    svc.store.save_message(m)
    return m


def private_requests(web, b, m):  # noqa: F811
    return [web.get(f"/api/follow-ups?business={b.id}"), web.post(f"/api/follow-ups/{m.id}", json={"done": True}),
            web.get(f"/api/calls/{m.call_id}"), web.get(f"/api/calls/{m.call_id}/recording")]


def test_owner_sees_only_their_businesses(web, svc, motel, restaurant):  # noqa: F811
    mine, theirs = message(svc, motel, "a"), message(svc, restaurant, "b")
    assert web.get("/api/me").status_code == 401
    assert {r.status_code for r in private_requests(web, motel, mine)} == {401}
    sign_in(web, svc, motel)
    me = web.get("/api/me").json()
    assert me["email"] == "ana@example.com" and [b["id"] for b in me["businesses"]] == [motel.id]
    assert [r.status_code for r in private_requests(web, motel, mine)] == [200, 200, 200, 404]  # no recording saved
    assert {r.status_code for r in private_requests(web, restaurant, theirs)} == {404}
    assert svc.store.call(theirs.call_id).messages[0].done_at is None


def test_owner_and_admin_sessions_are_separate(web, svc, motel):  # noqa: F811
    m = message(svc, motel, "a")
    web.post("/login", data={"password": "test-password"})
    assert web.get("/accounts").status_code == 200 and web.get("/api/me").status_code == 401
    web.post("/logout")
    sign_in(web, svc, motel)
    for path in ("/", "/accounts", "/bookings", "/businesses", "/simulator", f"/calls/{m.call_id}"):
        assert web.get(path).headers.get("location") == "/login", path
    assert web.post("/accounts", data={"email": "x@example.com", "business": motel.id}).headers["location"] == "/login"


def test_sign_in_and_out(web, svc, motel):  # noqa: F811
    sign_in(web, svc, motel)
    web.post("/api/logout")
    assert web.get("/api/me").status_code == 401
    assert login(web, "wrong-password") == 401 and login(web, email="nobody@example.com") == 401
    assert login(web, email=" ANA@Example.com ") == 200 and web.get("/api/me").status_code == 200


def test_no_sign_in_before_a_password_is_chosen(web, svc, motel):  # noqa: F811
    account(svc, motel)
    assert login(web, "") == 401 and login(web, "00") == 401


def test_link_works_once_and_expires(web, svc, motel):  # noqa: F811
    accounts, user = account(svc, motel)
    old, token = accounts.new_link(user.id), accounts.new_link(user.id)
    assert web.post("/api/link", json={"token": old}).status_code == 410  # replaced by the newer one
    assert web.post("/api/link", json={"token": token}).json()["email"] == "ana@example.com"
    for weak in ("short", "aaaaaaaaaaaaaa"):
        assert web.post("/api/password", json={"token": token, "password": weak}).status_code == 422
    assert web.post("/api/password", json={"token": token, "password": PASSWORD}).status_code == 200
    assert web.post("/api/password", json={"token": token, "password": PASSWORD}).status_code == 410
    token = accounts.new_link(user.id)
    with svc.db.session() as s:
        s.get(User, user.id).link_expires = utcnow() - timedelta(seconds=1)
    assert web.post("/api/password", json={"token": token, "password": PASSWORD}).status_code == 410


@pytest.mark.parametrize("change", ["password", "delete", "business"])
def test_changes_apply_to_open_sessions(web, svc, motel, restaurant, change):  # noqa: F811
    accounts, user = sign_in(web, svc, motel)
    if change == "business":
        accounts.save(user.email, "Ana", [restaurant.id])
        assert web.get(f"/api/follow-ups?business={motel.id}").status_code == 404
        return
    if change == "password":
        accounts.set_password(accounts.new_link(user.id), "another-good-one")
    else:
        accounts.delete(user.id)
    assert web.get("/api/me").status_code == 401


def test_guessing_is_slowed_down(web, svc, motel):  # noqa: F811
    sign_in(web, svc, motel)
    assert [login(web, "wrong") for _ in range(6)] == [401] * 5 + [429]
    assert login(web) == 429
    assert login(web, "wrong", "other@example.com") == 401  # someone else isn't locked out
    assert web.post("/login", data={"password": "test-password"}).headers["location"] == "/"


def test_admin_adds_changes_and_removes_accounts(web, svc, motel, restaurant):  # noqa: F811
    web.post("/login", data={"password": "test-password"})
    form = {"email": "Ana@Example.com", "name": "Ana", "business": [motel.id]}
    html = web.post("/accounts", data=form).text
    token = re.search(r'value="http://localhost:3100/set-password#([\w-]+)"', html).group(1)
    user = Accounts(svc.db).all()[0]
    assert token not in repr(vars(user)) and token not in web.get("/accounts").text
    assert web.post("/api/password", json={"token": token, "password": PASSWORD}).status_code == 200
    html = web.post("/accounts", data={**form, "business": [motel.id, restaurant.id]}).text
    assert "set-password" not in html and len(web.get("/api/me").json()["businesses"]) == 2
    assert "set-password#" in web.post(f"/accounts/{user.id}/link").text
    for bad in ({"email": "nope"}, {"business": []}, {"business": ["x"]}):
        assert 'role="alert"' in web.post("/accounts", data={**form, **bad}).text
    assert web.post("/accounts/nope/link").status_code == 404
    web.post(f"/accounts/{user.id}/delete")
    assert Accounts(svc.db).all() == [] and web.get("/api/me").status_code == 401
