# Voice Khata

Keep your daily accounts by voice, in your own language. Built for Round 2 of the
Wispr x Scaler Hackathon (Build for Bharat), theme: **Everyday access for all**.

A shopkeeper, a parent, a grandparent: many people in India track daily money in a
notebook because typing into an app in English is a barrier. Voice Khata lets them
speak an entry ("spent 45 rupees on bus", "బస్ కోసం 45 రూపాయలు ఖర్చు", "बस के लिए
45 रुपये खर्च"), hear it read back, confirm it, and ask for their day's totals -
all in English, Telugu or Hindi.

## What it does

- **Voice-first entry, end to end**: tap the mic, speak an expense or income entry,
  hear the parsed entry read back, then confirm by voice ("yes"/"అవును"/"हाँ") or
  tap. **Nothing is saved before explicit confirmation.**
- **Corrections by voice**: while confirming, say a corrected entry instead of
  yes/no and it replaces the pending one; "no"/"వద్దు"/"नहीं" discards it.
  After saving, "undo" removes the last entry.
- **Spoken summaries**: "how much did I spend today?", "आज कितना खर्च हुआ?",
  "నేడు ఎంత ఖర్చు చేశాను?" - answered by voice with today's spending and the
  running balance.
- **On-screen ledger**: today's entries with totals, always visible.
- **Three languages**: English, Telugu, Hindi - UI, recognition and spoken replies.

## What it deliberately does not do

- **No loans, debts or credit balances.** Scope is daily expense and income
  entries plus summaries. It never turns "gave Ravi 200" into a debt record.
- **No money movement, no bank connection, no account.** It is a notebook,
  not a payment app.
- **No open-ended language understanding.** Parsing is rule-based for everyday
  ledger phrasing in the three languages. Anything it cannot parse gets an
  honest "I did not catch that" reply - it never guesses and saves.
- **No cloud, no tracking.** Entries stay in this browser's localStorage on this
  device. Clearing site data erases them.

## Run it

```bash
docker compose up
```

Then open http://localhost:3000 in Chrome or Edge and allow the microphone.

No secret keys, no environment variables, no build step. The server is Python
standard library only.

## How it works

- **Recognition**: browser Web Speech API (te-IN / hi-IN / en-IN), requested per
  the chosen language. Recognition support and accuracy vary by browser and may
  route through the browser vendor's service.
- **Spoken replies**: device text-to-speech via `speechSynthesis`; the app picks
  the best installed voice for the language. Which language voices are installed
  depends on the device.
- **Parsing**: rule-based patterns for amount, spent/received direction, party
  and purpose in each language. Ambiguous direction is read back as an explicit
  assumption ("I heard this as money spent") before confirmation.
- **Server**: `server.py` serves the static app over HTTP with no framework.

## Built with AI assistance

I design and direct my projects and build them with AI coding tools. In line
with the hackathon's voice-first build brief, the implementation and the
three-language content were produced with AI assistance; full review and
on-device testing are ongoing.
