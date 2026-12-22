# First test, on your own phone

You need a Twilio account and a language model that works in the simulator. On AWS, speech is already set up; on your own
computer, set `STT_PROVIDER` and its key too.

1. **Simulator first.** Load the motel's real file from `businesses/private/` and type through a booking, a question it
   can't answer, and a few lines of Spanish.
2. **Buy one local number** with voice and SMS in Twilio. Put it in the file as `agent_number`; put your main mobile in
   `forward_to_human_number`. Load the file again.
3. **Add the Twilio settings** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `SMS_PROVIDER=twilio`: in `.env`, or with
   `deploy.py set` [on AWS](aws.md#connect-twilio).
4. **Make the app reachable** over public HTTPS: [on AWS](aws.md), or a tunnel such as ngrok or cloudflared for a quick
   test. Set `PUBLIC_BASE_URL` to that exact address and restart. A mismatch makes every call fail with "bad signature".
5. **In Twilio**, open the number → Voice → "A call comes in" → Webhook, `POST`, `https://YOUR-ADDRESS/twilio/voice`.
6. **Call the Twilio number directly**, then [forward your secondary mobile](forwarding.md) and call that.

## What to try

| Try | Expect |
|---|---|
| Book in English | Full read-back; saved only after your yes; a text; it appears in Bookings |
| Switch to Spanish halfway, then back | It follows you both ways, and repeats the notices in Spanish the first time |
| Ask something not in the notes | It says it doesn't know and offers staff or a message |
| Ask for a person, press a key on the staff phone | You're connected; staff first hear why you called |
| Ask for a person, don't answer | It comes back and takes a message |
| Talk over it | It stops and listens |
| Stay silent | It checks you're there, then ends politely |
| Keep talking for 5 minutes | It wraps up politely |

After each call, open it in the dashboard and check the recording, transcript, summary and cost. Listen for the **pause before
each reply**: that is the one thing tests can't judge. If it is too long, try a faster `LLM_MODEL` first.

## Then the pilot

The plan calls for 1 to 2 weeks of listen-only learning before going live. That mode isn't built. Until it is, use
staff-first forwarding and read every transcript daily, adding whatever callers asked that the notes lacked.
