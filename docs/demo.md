# Show it to someone

Double-click **Start demo.bat**. Your browser opens, already signed in, with a sample restaurant and a sample motel.
It is free, needs no accounts and makes no phone calls or texts. Close the black window to stop.

It needs [Python 3.13](https://www.python.org) and [Node.js](https://nodejs.org). The first start sets things up and can take
several minutes, so do that before your meeting. After that it takes a few seconds and works without internet.

Every start makes the sample data afresh. It never opens your `.env` or your real data.

## A five-minute walkthrough

1. **Dashboard:** "This is what the owner sees in the morning: what the phone brought in while they were busy."
2. **Test your assistant**, then **Talk to it:** allow the microphone and speak to it as a caller. Say one thing at a time:
   - "I'd like a table for four tomorrow at 7 PM."
   - "Jordan."
   - "Yes, that's right."
   - "Do you have parking?"
   - "No, that's all."
3. **Reservations:** go to tomorrow and drag the time to 7 PM. The booking you just made is on a table.
4. **Calls:** open the call at the top. The recording, the words and the summary are there.
5. **Follow-ups:** the party of 25 that called while everyone was busy.
6. **Switch to the motel** at the top left. The same product, with rooms instead of tables.

Tip: open **Live** in a second window while someone talks, and they can watch the call happen.

## Be straight about what this is

- The businesses, callers and calls are made up. The recordings are of your own test calls.
- With the free local AI set up, the assistant understands ordinary sentences and Spanish. It is a small model, so it can
  still get something wrong, and a spoken reply takes a few seconds. The paid AI for real calls is stronger. Close games,
  video and extra browser tabs first: it needs most of the graphics card. If the page says **Practice mode is on**, it is
  using simple rules instead, so use short, plain sentences like the ones above. The booking rules, the table plan and the screens are the real product.
- Messages and Planned features aren't built yet, so they don't appear here.
- Answering a real phone number needs Twilio and a server. That part has not been tried with real callers.

## Make it sound better, still free

Follow [the free local guide](free-local.md), steps 1 and 2. The demo then uses the local AI and the better voices by itself,
in English and Spanish. You don't need step 3.

If the microphone doesn't work, press **Type instead**. The rest is the same.
