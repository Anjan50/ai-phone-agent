"""The demo you can show someone: python -m app.demo   (or double-click "Start demo.bat")

Runs the whole product on this computer with two made-up businesses, free, and with no accounts.
It never reads .env or touches your real data: everything is in data/demo, made afresh at each start.
"""
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Request
from fastapi.responses import RedirectResponse

from .business import BusinessConfig
from .config import ROOT, Settings
from .db import Booking, Business, Message, Order, utcnow
from .service import Service

WEB = ROOT / "web"
DATA = ROOT / "data" / "demo"
BACKEND, OWNER_APP = 8000, 3100
# 127.0.0.1, not localhost: the browser then keeps the demo's sign-in apart from a real one on localhost.
URL = f"http://127.0.0.1:{OWNER_APP}"
LOCAL_AI = "phone-agent-local"

COMMON = dict(forward_to_human_number="+12105550111", forwarding_mode="staff_first", staff_ring_by="app",
              ring_delay_seconds=15, recording_notice={"en": "This call may be recorded."})
RESTAURANT = dict(
    COMMON, slug="demo-restaurant", name="Casa Verde", type="restaurant", city="Sample, San Antonio",
    address="200 Example Street, San Antonio, TX", timezone="America/Chicago",
    phone_number="+12105550100", agent_number="+12105550199",
    hours={d: ["11:00-22:00"] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")},
    booking=dict(max_size=8, max_days_ahead=60, capacity=40, seating_minutes=90, last_seating_minutes_before_close=60),
    knowledge="""MENU
- Enchiladas verdes are $15, the carne asada plate is $22, and vegetarian tamales are $14.
- We have vegetarian and gluten-free options. The kitchen uses peanuts and tree nuts, so tell us about any allergies.
SEATING
- There is indoor dining and a covered patio. Dogs are welcome on the patio.
- Tables are held for 15 minutes.
PARKING
- Parking is free in the lot behind the building. The entrance is on Example Street.
""",
    spots=[dict(name=str(i), seats=n, kind=k) for i, (n, k) in enumerate(
        [(2, "window")] * 3 + [(4, "indoor")] * 5 + [(6, "indoor")] * 2 + [(4, "patio")] * 3 + [(8, "patio")], 1)],
    offers=[dict(id="flan", title="Homemade flan", when="After someone books a table",
                 says="Would you like me to set aside our homemade flan for the table?", price=7),
            dict(id="patio", title="Patio seating", when="Groups of four or more",
                 says="The covered patio is lovely for groups. Shall I note that you'd like it?", price=0)],
    menu=[dict(name=n, price=p) for n, p in (("Enchiladas verdes", 15), ("Carne asada plate", 22),
                                             ("Vegetarian tamales", 14), ("Kids plate", 8), ("Homemade flan", 7))])
MOTEL = dict(
    COMMON, slug="demo-motel", name="Desert Rose Motel", type="motel", city="Sample, Tucson",
    address="100 Example Road, Tucson, AZ", timezone="America/Phoenix",
    phone_number="+15205550100", agent_number="+15205550199",
    hours={d: ["07:00-23:00"] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")},
    booking=dict(max_size=14, max_days_ahead=180, capacity=12),
    knowledge="""ROOMS AND PRICES
- Queen room, one queen bed, sleeps 2: $79 a night plus tax
- Double queen room, two queen beds, sleeps 4: $95 a night plus tax
- Every room has free Wi-Fi, air conditioning and a mini fridge.
CHECK-IN AND CHECK-OUT
- Check-in is from 3 PM and check-out is by 11 AM.
POLICIES
- You can cancel for free until 6 PM the day before you arrive.
- Pets: up to two dogs are welcome, for $15 a night each.
- Parking is free, right outside the rooms.
""",
    spots=[dict(name=str(n), seats=2 if n % 2 else 4, kind="Queen room" if n % 2 else "Double queen room")
           for n in (*range(101, 107), *range(201, 207))],
    offers=[dict(id="late", title="Late check-out", when="Stays of two nights or more",
                 says="Would you like a 1 PM check-out for ten dollars?", price=10)])

HELLO = "Thanks for calling {name}. I'm an automated assistant, and this call may be recorded. How can I help?"
# (hours ago, last digits of the number, name, outcome, seconds, summary, what was said: caller first, then in turn)
RESTAURANT_CALLS = [
    (1.2, 41, "Maya Thompson", "booked", 96, "Maya Thompson booked a table for 4 tonight at 7 PM.",
     ["Hi, could I get a table for four tonight at seven?", "Yes, seven is open. What name should I put it under?",
      "Maya Thompson.", "That's a table for four tonight at 7 PM, for Maya Thompson. Is that right?", "That's right, thank you.",
      "You're booked. See you tonight!"]),
    (2.1, 42, "Daniel Kim", "ordered", 118, "Daniel Kim ordered 2 enchiladas verdes and a kids plate to pick up.",
     ["I'd like to order some food to pick up.", "Of course. What would you like?", "Two enchiladas verdes and a kids plate.",
      "That's two enchiladas verdes and one kids plate, $38. What time will you pick it up?", "Around six thirty. It's for Daniel.",
      "Your order is in, Daniel. You pay when you collect it."]),
    (4.4, 43, "Priya Shah", "info", 41, "Asked about nut allergies. Was told the kitchen uses peanuts and tree nuts.",
     ["Is your kitchen nut free? My son has an allergy.",
      "No. The kitchen uses peanuts and tree nuts, so please tell the staff about any allergies.", "Good to know, thanks."]),
    (6, 44, "Robert Hayes", "info", 74, "Robert Hayes would like to host 25 people for a retirement dinner. Left a message.",
     ["We're planning a retirement dinner for twenty-five people.",
      "That's more than I can book myself. I can pass it to the manager. What day are you thinking of?", "The second Friday of next month.",
      "Thank you. I'll pass that on, and someone will call you back."]),
    (21, 45, "", "transferred", 33, "The caller asked for a manager about a bill and was put through to staff.",
     ["I was charged twice last night.", "I'm sorry about that. Let me get someone who can help. One moment."]),
    (23, 46, "Elena Garza", "booked", 88, "Elena Garza booked a table for 2 today at 12:30 PM.",
     ["Can I book lunch for two tomorrow, twelve thirty?", "Yes, that's open. What name should I put it under?", "Elena Garza.",
      "A table for two at 12:30 PM, for Elena Garza. Is that right?", "Yes.", "You're booked."]),
    (27, 47, "", "info", 26, "Asked where to park. Was told about the free lot behind the building.",
     ["Where do I park?", "Parking is free in the lot behind the building. The entrance is on Example Street."]),
    (46, 41, "Maya Thompson", "info", 38, "Asked whether dogs are allowed. They are welcome on the patio.",
     ["Can we bring our dog?", "Yes, dogs are welcome on the covered patio."]),
    (52, 48, "Marcus Lee", "booked", 102, "Marcus Lee booked a table for 6 tomorrow at 6:30 PM.",
     ["I need a table for six, on Example Street, for a birthday.", "Happy to help. What day and time?",
      "This week, six thirty in the evening. Marcus Lee.", "You're booked, Marcus. We'll see you then."])]
MOTEL_CALLS = [
    (0.8, 51, "Ana Ortiz", "booked", 124, "Ana Ortiz booked a queen room tonight for 2 nights.",
     ["Do you have a room for tonight? Two of us, two nights.", "Yes, we have a queen room at $79 a night plus tax. What name is it under?",
      "Ana Ortiz.", "A queen room tonight for two nights, two guests, for Ana Ortiz. Is that right?", "Perfect.", "You're booked. Check-in is from 3 PM."]),
    (3, 52, "James Carter", "info", 52, "James Carter says the heater in room 104 isn't working. Left an urgent message.",
     ["Hi, I'm in room 104 and the heater isn't working.", "I'm sorry about that. I'll let the front desk know right away. What's your name?",
      "James Carter.", "Thank you, James. I've marked it as urgent."]),
    (7, 53, "Sofia Reyes", "booked", 110, "Sofia Reyes booked a double queen room tomorrow for 3 nights.",
     ["We need a room for four people from tomorrow, three nights.", "A double queen room sleeps four, at $95 a night plus tax. Shall I book it?",
      "Yes please, Sofia Reyes.", "You're booked, Sofia."]),
    (22, 54, "", "info", 29, "Asked about pets. Up to two dogs are welcome, for $15 a night each.",
     ["Do you take dogs?", "Yes, up to two dogs are welcome, for $15 a night each."]),
    (30, 55, "Will Brandt", "info", 81, "Will Brandt needs 10 rooms for a work crew. Left a message.",
     ["I've got a road crew, about ten rooms for a week.", "I can pass that to the manager, who handles group rates. When would you arrive?",
      "The first Monday of next month.", "Thank you. Someone will call you back."])]


def _call(svc: Service, b: Business, ago: float, digits: int, name: str, outcome: str, seconds: int, summary: str,
          said: list[str], n: int) -> str:
    phone = f"{b.phone_number[:-2]}{digits}"
    call, _ = svc.store.open_call(b, f"demo-{b.slug}-{n}", phone)
    lines, t = [], 0.5
    for i, text in enumerate([HELLO.format(name=b.name), *said]):
        lines.append({"role": "caller" if i % 2 else "agent", "text": text, "t": round(t, 1), "lang": "en"})
        t += seconds / (len(said) + 1)
    at = utcnow() - timedelta(hours=ago)
    svc.store.update_call(call.id, started_at=at, ended_at=at + timedelta(seconds=seconds), ai_seconds=seconds,
                          outcome=outcome, summary=summary, transcript=lines, staff_accepted=outcome == "transferred")
    svc.store.remember_caller(b.id, phone, name)
    return call.id


def _fill(svc: Service, b: Business, calls: list) -> None:
    today = datetime.now(ZoneInfo(b.timezone)).date()
    ids = [_call(svc, b, *c, n) for n, c in enumerate(calls)]
    # Four quieter weeks behind them, so the charts have a shape. Same calls, at other times.
    now = datetime.now(ZoneInfo(b.timezone))
    for day in range(3, 28):
        for k in range(2 + (day * 7) % 4 + 2 * ((today - timedelta(days=day)).weekday() >= 4)):
            source = calls[(day * 3 + k) % len(calls)]
            at = datetime.combine(today - timedelta(days=day), datetime.min.time(), now.tzinfo) + timedelta(
                hours=[12, 18, 17, 19, 11, 20, 15][(day + 2 * k) % 7], minutes=(day * 13 + k * 17) % 60)
            _call(svc, b, (now - at).total_seconds() / 3600, *source[1:], 1000 + day * 10 + k)

    def book(name: str, digits: int, size: int, days: int, clock: str = "", call: str | None = None, **more) -> None:
        svc.store.add_booking(b, Booking(
            business_id=b.id, call_id=call, guest_name=name, phone=f"{b.phone_number[:-2]}{digits}",
            party_size_or_nights=size, date=today + timedelta(days=days), time=clock, status="confirmed", **more), "")

    def message(call: str, ago: float, name: str, digits: int, body: str, **more) -> None:
        svc.store.save_message(Message(business_id=b.id, call_id=call, name=name, body=body, created_at=utcnow() - timedelta(hours=ago),
                                       callback_number=f"{b.phone_number[:-2]}{digits}", **more))

    if b.type == "restaurant":
        book("Maya Thompson", 41, 4, 0, "19:00", ids[0])
        book("Elena Garza", 46, 2, 0, "12:30", ids[5])
        book("Marcus Lee", 48, 6, 1, "18:30", ids[8], special_requests="Birthday")
        for name, digits, size, days, clock in (("Olivia Chen", 61, 2, 0, "18:00"), ("The Patel family", 62, 5, 0, "18:30"),
                                                ("Grace Miller", 63, 4, 0, "19:30"), ("Tom Alvarez", 64, 2, 0, "20:00"),
                                                ("Hannah Scott", 65, 3, 1, "19:00"), ("Luis Romero", 66, 8, 2, "18:00")):
            book(name, digits, size, days, clock)
        message(ids[3], 6, "Robert Hayes", 44, "Wants to host a retirement dinner. Asked about a set menu.", kind="group",
                subject="Retirement dinner for 25", facts={"size": 25, "when": "The second Friday of next month", "occasion": "Retirement dinner"})
        message(ids[4], 21, "", 45, "Says the card was charged twice last night. Please check and call back.", subject="Charged twice")
        for name, digits, items, clock, call in (
                ("Daniel Kim", 42, [(2, "Enchiladas verdes", 15), (1, "Kids plate", 8)], "18:30", ids[1]),
                ("Nora Blake", 67, [(1, "Carne asada plate", 22), (2, "Homemade flan", 7)], "19:15", None)):
            svc.store.save_order(Order(business_id=b.id, call_id=call, name=name, phone=f"{b.phone_number[:-2]}{digits}", date=today,
                                       time=clock, items=[dict(qty=q, name=n, note="", price=p) for q, n, p in items]))
        gaps = {"Do you have live music?": 4, "Do you have high chairs?": 2}
    else:
        book("Ana Ortiz", 51, 2, 0, call=ids[0], guests=2, room_type="Queen room")
        book("Sofia Reyes", 53, 3, 1, call=ids[2], guests=4, room_type="Double queen room")
        for name, digits, nights, days, guests, room in (
                ("James Carter", 52, 4, -1, 1, "Queen room"), ("The Nguyen family", 71, 3, 0, 4, "Double queen room"),
                ("Ruth Ellis", 72, 2, 2, 2, "Queen room"), ("Omar Farouk", 73, 5, 3, 3, "Double queen room")):
            book(name, digits, nights, days, guests=guests, room_type=room)
        message(ids[1], 3, "James Carter", 52, "The heater in room 104 isn't working.", kind="urgent", subject="No heat in room 104")
        message(ids[4], 30, "Will Brandt", 55, "Needs about 10 rooms for a week, for a road crew.", kind="group",
                subject="10 rooms for a work crew", facts={"size": 10, "when": "The first Monday of next month"})
        gaps = {"Is there a pool?": 5, "Do you have a gym?": 2}
    for question, times in gaps.items():
        for _ in range(times):
            svc.store.note_gap(b.id, question, "en")


def seed(svc: Service) -> None:
    """Two made-up businesses with a month behind them. Dates are counted from today."""
    with svc.db.session() as s:
        made = [Business(**BusinessConfig(**x, spanish=svc.settings.tts_provider == "piper").model_dump()) for x in (RESTAURANT, MOTEL)]
        s.add_all(made)
    for b, calls in zip(made, (RESTAURANT_CALLS, MOTEL_CALLS)):
        _fill(svc, b, calls)


def local_ai_ready(url: str = "http://127.0.0.1:11434") -> bool:
    try:
        with urllib.request.urlopen(f"{url}/api/tags", timeout=2) as r:
            return any(m["name"].split(":")[0] == LOCAL_AI for m in json.load(r)["models"])
    except (OSError, ValueError, KeyError):
        return False


def ai_keeps_up(url: str = "http://127.0.0.1:11434") -> bool:
    """Loads the model, then times it. When other apps fill the graphics card it still answers, but far too slowly to talk to."""
    def ask(words: str, timeout: int) -> None:
        body = {"model": LOCAL_AI, "prompt": words, "stream": False, "think": False, "options": {"num_predict": 20}}
        urllib.request.urlopen(urllib.request.Request(f"{url}/api/generate", json.dumps(body).encode(),
                                                      {"Content-Type": "application/json"}), timeout=timeout).read()
    try:
        ask("Say hello.", 90)
        ask("Count from one to twenty in words.", 4)
        return True
    except OSError:  # includes running out of time
        return False


def _keep_awake(url: str) -> None:
    """Ollama drops a model after 5 quiet minutes, and loading it again would leave the next caller waiting."""
    while True:
        time.sleep(200)
        try:
            urllib.request.urlopen(urllib.request.Request(
                f"{url}/api/generate", json.dumps({"model": LOCAL_AI}).encode(), {"Content-Type": "application/json"}), timeout=120).close()
        except OSError:
            pass  # a busy or stopped Ollama shows up in the call itself


def demo_settings(ai_ready: bool) -> Settings:
    """Whatever is free and already on this computer. _env_file=None: your keys and data stay out of it."""
    speech = {}
    try:
        from .providers.local_speech import has_piper, whisper_folder
        if whisper_folder() and (has_piper() or os.name == "nt"):
            speech = dict(stt_provider="whisper", tts_provider="piper" if has_piper() else "windows")
    except ImportError:
        pass
    ai = dict(llm_provider="ollama", llm_model=LOCAL_AI) if ai_ready else dict(llm_provider="practice")
    return Settings(_env_file=None, database_url=f"sqlite:///{(DATA / 'demo.db').as_posix()}", recording_store=str(DATA / "recordings"),
                    secret_key=secrets.token_urlsafe(48), admin_password=secrets.token_urlsafe(24), cookie_secure=False,
                    public_base_url=f"http://127.0.0.1:{BACKEND}", owner_app_url=URL, sms_provider="log", twilio_auth_token="",
                    twilio_account_sid="", **ai, **(speech or dict(stt_provider="deepgram", tts_provider="polly")))


def create_demo(settings: Settings) -> FastAPI:
    """The normal app, plus one address that signs you in. That address exists only here, never on a real server."""
    from .main import create_app
    from .routes.api import start_session
    svc = Service(settings)
    seed(svc)
    app = create_app(settings, svc)
    owner = app.state.accounts.save("demo@example.com", "Rosa Méndez", [b.id for b in svc.store.businesses()])

    @app.get("/api/demo")
    async def enter(request: Request):
        start_session(request, owner)
        return RedirectResponse(f"{URL}/dashboard", 303)
    return app


def _busy(port: int) -> bool:
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", port)) == 0


def _build_web(node: str) -> None:
    if not (WEB / "node_modules" / "next").exists():
        print("Getting the owner app's parts. Only needed once, and takes a few minutes...")
        subprocess.run([shutil.which("npm") or "npm", "ci"], cwd=WEB, check=True)
    made = WEB / ".next" / "demo-build"  # a build made for something else doesn't have this file
    sources = [p for p in (*WEB.glob("*.*"), *(WEB / "src").rglob("*"), *(WEB / "public").rglob("*"))
               if p.is_file() and p.name not in ("next-env.d.ts", "tsconfig.tsbuildinfo")]
    if made.exists() and made.stat().st_mtime > max(p.stat().st_mtime for p in sources):
        return
    print("Building the owner app. Only needed after a change, and takes about a minute...")
    subprocess.run([node, _next(), "build"], cwd=WEB, check=True, stdout=subprocess.DEVNULL, env=_web_env())
    made.touch()


def _next() -> str:
    return str(Path("node_modules") / "next" / "dist" / "bin" / "next")


def _web_env() -> dict:
    return {k: v for k, v in os.environ.items() if k != "STANDALONE"} | {
        "BACKEND_URL": f"http://127.0.0.1:{BACKEND}", "NEXT_TELEMETRY_DISABLED": "1"}


def _open_when_ready(open_browser: bool) -> None:
    for _ in range(240):
        if _busy(BACKEND) and _busy(OWNER_APP):
            print(f"\nThe demo is ready: {URL}/api/demo\nKeep this window open while you show it. Close it to stop.\n")
            if open_browser:
                webbrowser.open(f"{URL}/api/demo")
            return
        time.sleep(0.5)


def main() -> None:
    import uvicorn
    if taken := [p for p in (BACKEND, OWNER_APP) if _busy(p)]:
        sys.exit(f"Something is already running at port {taken[0]}: the demo itself, or your normal copy of the app. "
                 "Close that first, then start the demo again.")
    if not (node := shutil.which("node")):
        sys.exit("Node.js is missing. Install it from https://nodejs.org, then start the demo again.")
    _build_web(node)
    for old in ("demo.db", "demo.db-journal"):
        (DATA / old).unlink(missing_ok=True)
    shutil.rmtree(DATA / "recordings", ignore_errors=True)
    if ai := local_ai_ready():
        print("Loading the AI. This can take a minute...")
        if not (ai := ai_keeps_up()):
            print("This computer is too busy for the AI right now, so the demo will use practice mode.\n"
                  "To use the AI, close this window and other apps (games, video, extra browser tabs), then start again.")
    settings = demo_settings(ai)
    print("Assistant:", "the free AI on this computer" if settings.llm_provider == "ollama" else
          "practice mode (simple rules, not the real AI)")
    print("Talking by microphone:", "on" if settings.stt_provider == "whisper" else "off, so you type instead")
    app = create_demo(settings)
    web = subprocess.Popen([node, _next(), "start", "-H", "127.0.0.1", "-p", str(OWNER_APP)], cwd=WEB, env=_web_env(),
                           stdout=subprocess.DEVNULL)
    if settings.llm_provider == "ollama":
        threading.Thread(target=_keep_awake, args=(settings.ollama_url,), daemon=True).start()
    threading.Thread(target=_open_when_ready, args=("--no-browser" not in sys.argv,), daemon=True).start()
    try:
        uvicorn.run(app, host="127.0.0.1", port=BACKEND, log_level="warning", timeout_keep_alive=75)
    finally:
        web.terminate()


if __name__ == "__main__":
    main()
