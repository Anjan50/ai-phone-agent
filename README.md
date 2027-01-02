# AI phone agent for restaurants and motels

Answers a business's existing phone number through call forwarding. It answers questions from the business's own notes,
takes and confirms bookings in English or Spanish, texts a confirmation, and hands callers to staff.
Every call ends with a recording, a transcript, a one-line summary and an estimated cost.

## Watch the demo

[![Watch the three-minute demo on YouTube](video/thumbnail.png)](https://youtu.be/UYzDG2O9mh8)

[A three-minute video](https://youtu.be/UYzDG2O9mh8) of the first working version: a test call that books a table, then the
owner app. The businesses and guests are made up, the caller is a computer voice, and the narration is an AI copy of
Anjan's own voice.

## Show it to someone

Double-click `Start demo.bat`. It runs the whole product on your computer with sample businesses, free, with no accounts.
[What to show and what to say](docs/demo.md).

## Run it on your computer

Needs Python 3.13. On Windows, keep the project in a short path such as `C:\phone-agent`; one AWS package has
file names that go past the Windows path limit in deep folders.

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m app.cli init
python -m app.cli load businesses/example-motel.yaml businesses/example-restaurant.yaml
uvicorn --factory app.main:create_app --port 8000 --timeout-keep-alive 75
```

Open http://localhost:8000. The password is `ADMIN_PASSWORD` in `.env`. The **Simulator** page lets you talk to the agent
by typing. It needs only a language model: AWS credentials (see [turning on the real AI](docs/aws.md#turn-on-the-real-ai)), or
`LLM_PROVIDER=anthropic` or `openai` with a key.

No model yet? Set `LLM_PROVIDER=practice` for a free, rule-based stand-in. It is not an AI and understands only simple
sentences, but it runs the real booking rules and dashboard. It refuses to answer real phone calls.

`python -m app.cli check` shows what is configured. `python -m app.cli voices` makes ElevenLabs and Polly samples at
phone quality in `data/voices`, so the owner can pick by ear (costs a few cents at most).

## Guides

0. [Free, on your own computer: talk to it by microphone](docs/free-local.md)
1. [First test on your own phone](docs/first-test.md)
2. [Call forwarding by carrier](docs/forwarding.md)
3. [Running it on AWS](docs/aws.md)

## The owner app

`web/` is what owners use. It shows their calls (live, and past ones with recordings), reservations on a table or room
plan, follow-ups, guests, pickup orders, offers, insights and settings, and lets them test the assistant by typing.
**See a demo** on its front page opens made-up businesses. Messages and Planned features appear only there, because they
aren't built.

- **Tables and rooms:** once added in Settings, each booking gets one, and none is given twice.
- **Pickup orders:** the assistant takes them only when the menu in Settings has dishes. Guests pay when they collect.
- **Privacy:** owners can turn recording off, set how long recordings and transcripts are kept, delete a call, or delete
  everything about one guest. Backups can hold deleted data for up to 30 more days.
- **Legal pages:** `/privacy` and `/terms` are drafts and say so. Have a lawyer check them, then fill in `legal` in
  `web/src/lib/brand.ts`.

## Follow-ups

Messages callers leave become a to-do list in the owner app (`web/`): urgent first, then groups, then the rest.
The assistant picks the kind when it takes the message. If `notify_number` is set, staff get a text for every
message, and urgent ones start with "URGENT".

## Owner accounts

`ADMIN_PASSWORD` opens your own dashboard, which shows every business. Owners never get it. They sign in to the
owner app in `web/` with their own email, and see only the businesses you give them.

1. Run the backend on port 8000, then `npm install` and `npm run dev -- --port 3100` in `web/`.
2. In your dashboard, open **Accounts**, add the person and tick their businesses.
3. Send them the link it shows. They choose a password and are signed in. It works once, for 7 days.

Forgotten password: press **New password link** and send that. Using it signs them out everywhere else. Removing an
account signs them out at once. Set `OWNER_APP_URL` to the owner app's address, which the links start with, and
`BACKEND_URL` when running or building `web/` if the backend isn't on this computer.

## Add a business

Copy an example to `businesses/private/` (ignored by git), fill it in, and `load` it. Load again after any edit; the next
call uses it. A business that its owner has changed in the owner app is left as it is, unless you use `load --replace`,
which overwrites those changes. The agent treats `knowledge` as the only truth, so anything missing becomes a transfer or a message.

## Change a provider

| Part | Setting in `.env` | Choices |
|---|---|---|
| Language model | `LLM_PROVIDER`, `LLM_MODEL` | `bedrock` (default), `anthropic`, `openai`, `practice` (simulator only) |
| Hearing | `STT_PROVIDER` | `deepgram` (default; detects the end of a sentence itself), `transcribe` (slower) |
| Voice | `TTS_PROVIDER` | `polly` (default), `elevenlabs` |
| Texts | `SMS_PROVIDER` | `twilio`, `log` (writes to the server log only) |
| Recordings | `RECORDING_STORE` | a folder, or `s3://bucket/prefix` |

Phone calls use Twilio. To add another carrier, write a sibling of `app/providers/telephony_twilio.py` and
`app/routes/twilio.py`; the call engine does not know about Twilio.

The agent's instructions are in `config/runtime_prompt.txt` (your prompt, unchanged) and
`config/runtime_prompt_addendum.txt` (how to use the booking tools and speak on a phone).

## How a call flows

`/twilio/voice` → ring staff first, if the app does that → `/twilio/media` (audio both ways: hearing → model → voice) →
hang up, or ring staff → if nobody presses a key, back to the agent to take a message.

- `app/agent/session.py` runs the call: interruptions, silence, time limit, language, saving.
- `app/agent/tools.py` is everything the model may do. Code, not the prompt, refuses to save a booking until it has been
  read back and the caller has spoken since.
- `app/store.py` holds booking rules and capacity.

## Know before launch

- **Capacity counts only bookings the agent took.** It cannot see your booking system or paper book. Set `capacity` to
  what you hold back for phone bookings.
- **Costs shown are estimates.** Prices are in `config/rates.yaml`; the ones marked unverified need your real rate.
- **US texts need registration.** Register for A2P 10DLC in the Twilio console, or carriers will block texts from a
  local number. The dashboard's "queued" means
  Twilio accepted the text, not that it arrived; check delivery in the Twilio console. The booking is saved either way.
- **The staff part of a call isn't recorded.** Recording stops when the agent hands over.
- **Repeat callers:** after 4 calls without a booking in 24 hours, a number is flagged; after 8, its calls go to staff instead.
- **Legal:** the recording notice and AI disclosure are on in the example files. Recording and disclosure law varies by
  state. Check yours before launch. The app never makes marketing calls.

## Not built yet

Billing, owners signing up by themselves, two-way texting with guests, and listen-only learning. Your own dashboard
has one shared password, so give it only to people who may see every business.

## Tests

```powershell
pip install -r requirements-dev.txt
pytest
```

No accounts needed. To run against PostgreSQL, set `TEST_DATABASE_URL` to an **empty throwaway** database: its tables
are dropped before every test.

For the owner app, run `npm run lint` and `npm run build` in `web/`. GitHub runs all of this on every push, and also builds
the containers and checks that each address reaches the right one.
