# Call forwarding by carrier

Callers keep dialing the number they know. Forward only **unanswered** calls (recommended), so staff get the first chance.
Set `forwarding_mode: staff_first` and `staff_ring_by: carrier`. For every call to go to the agent, forward **all** calls
and use `always_ai`, or `staff_ring_by: app` if this app should ring staff first.

`AGENT` below is the business's `agent_number` (10 digits). Dial from the line being forwarded.

> Carriers change codes, and they vary by plan and region. Only the AT&T Phone and landline codes below come from the carrier's own pages;
> the rest come from third-party guides or a reseller's manual. Confirm with the carrier, then test.

| Carrier | Unanswered calls: on | Off | Notes |
|---|---|---|---|
| Verizon Wireless | `*71` + AGENT, call | `*73` | Also covers busy |
| T-Mobile | `**61*1AGENT#`, call | `##61#`, call | Ring time: `**61*1AGENT**20#` (5 to 30 seconds, steps of 5) |
| AT&T Wireless | `*61*1AGENT#`, call | `#61#`, call | Sources disagree. If it fails, ask AT&T for "conditional forwarding, no answer" |
| AT&T Phone (digital home phone) | `*92`, AGENT, `#` | `*93#` | From [AT&T's star code page](https://www.att.com/support/article/u-verse-voice/KM1000459/). Busy: `*90` / `*91#` |
| AT&T traditional landline | Ask AT&T | | Its pages list only all-calls forwarding, `*72` / `*73` |
| AT&T Business phone | Online account, [Manage Call Forwarding](https://www.att.com/support/smallbusiness/article/smb-local-long-distance/KM1181691/) | Same page | |
| Spectrum Business | `*92`, AGENT | `*93` | Busy: `*90` / `*91`. May need switching on in the online account |
| Comcast Business | VoiceEdge portal → Feature Settings → Call Forwarding | Same page | Choose "no answer" and set the rings |
| Anything else, or an office phone system | Ask for "**no-answer call forwarding** to an outside number" | | On a phone system, change it there, not at the carrier |

For **all** calls, most US carriers use `*72` + AGENT, and `*73` to stop.

## Check it

1. Call the business from a **different** phone and don't pick up. The agent should answer.
2. Voicemail answers instead? It picks up sooner than forwarding does. Shorten the forwarding time, or have voicemail removed.
3. Call again and pick up. Staff should get the call as usual.
4. Note the "off" code somewhere staff can find it. That is the emergency stop.

## Two traps

- **Loops:** the staff transfer number must not be the forwarded line, or a transfer comes straight back to the agent.
  Use a mobile or a second line. The app refuses a file where the two are the same.
- **Ring time:** with carrier forwarding, the carrier decides how long staff have. `ring_delay_seconds` applies only when
  `staff_ring_by` is `app`.
