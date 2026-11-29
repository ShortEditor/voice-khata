# Voice Khata

A spoken customer ledger (katha) for small shops. Say who paid or who owes, hear it read back,
confirm, done. English, Telugu and Hindi. Built for Round 2 of the Scaler x Wispr Hackathon
(Build for Bharat), theme: **Everyday access for all**.

Live: https://voice-khata-beta.vercel.app/

## What it does

- Tap the mic and speak: "Ramesh paid 70 rupees", "Ramesh credit 200 rupees",
  "తరుణ్ 50 రూపాయలు ఇచ్చాడు", "how much does Ramesh owe?", "undo".
- The app reads the entry back. **Nothing is saved before you confirm** (by voice or by tap).
- Existing customers are matched. A similar name asks "is this X or a new customer?" and is never merged on its own.
- If it is unclear who gave to whom (first person, "to X", negation), the app asks: credit or payment?
- Balances and a customer list stay on screen.

## How it understands

1. Built-in rules read the customer, amount and direction.
2. Only if the rules cannot decide, an optional AI model (Sarvam 105B, needs a key) suggests the
   customer and direction. Its output is limited to a fixed schema, customers are matched by id,
   the amount always comes from the spoken digits, and every suggestion is marked and still needs
   confirmation. Model suggestions can be wrong. If the AI is off or fails, the app just asks.

## Privacy

Entries are stored in this browser's localStorage only. Your browser's speech service may process
what you say. Reply text (including customer names) is sent to Sarvam AI to make the realistic
voice, and when the rules cannot understand a sentence, that sentence and your customer names are
sent to a Sarvam AI model for a suggestion. Without a key, nothing is sent to Sarvam.

## Run it

Needs: Docker, or Python 3. A Chrome-class browser with speech recognition and microphone permission.

```bash
docker compose up --build        # then open http://localhost:3000
# or
python server.py                 # PORT=3000 by default
```

The app starts without any key: device voice and the built-in rules work. For the realistic voice
and AI suggestions, copy `.env.example` to `.env`, set `SARVAM_API_KEY`, and run
`docker compose --env-file .env up --build`.

## Tests

```bash
for f in tests/*.test.js; do node "$f"; done
```

Also run in GitHub Actions (`.github/workflows/ci.yml`), including a keyless docker compose smoke test.

## Limits

- Rate limits and daily counters are best effort, not a hard spending cap. The real limit is your Sarvam credit balance.
- Tested in a desktop browser and mobile emulation. Real microphone use on phones is not yet verified.
- Telugu and Hindi interface and privacy wording has not been reviewed by native speakers.
- Built by the author's direction with AI coding tools; full review and on-device testing are still pending.
