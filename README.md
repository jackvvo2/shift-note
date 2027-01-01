# Shift Note

Shift Note turns a closing manager's voice memo and phone photos into tomorrow's **prep list**, **order list**, and **repair list**. Each line points back to the memo or photo it came from. Nothing is ordered until the owner approves it.

The sample restaurant, vendors, prices, photos, and memo are invented.

## What it does today

- Load a synthetic sample shift in one tap: a closing memo plus a close sheet, invoice, and equipment note.
- Record a memo in the browser or upload audio and photos.
- Call **gemini-3.8-flash** from the server and show Prep, Order, and Repair lists.
- Tap a source on any line to highlight the matching memo sentence or photo.
- If `GEMINI_API_KEY` is missing, run in clearly labeled **demo mode** with sample lists. Demo lists are not a Gemini result.
- **Approve**, **Hold**, or **Edit** each line. Editing an approved line sends it back for a new approval.
- See every choice in a timestamped **action log**. Sending is simulated: no message goes to a supplier or repair company.
- Lists, decisions, and the log stay in the owner's own browser, so a hold survives a page reload.

## How Gemini is used

The browser never sees the API key. `POST /api/analyze` sends the memo audio and photos to Gemini with the official `@google/genai` SDK. The model is `gemini-3.8-flash` only. The prompt asks for structured JSON: a transcript, three lists, a source on every line, and any instruction-like sentence flagged instead of followed.

Native audio and image parts are sent inline. A live probe on 1 Jan 2027 confirmed text, image, audio, and combined audio-plus-image input on `gemini-3.8-flash`, so this build does not use a transcription or OCR fallback.

### When Gemini is busy

- A 503 gets one automatic retry after a short wait. A 429 is not retried, because that would use more quota.
- The last successful live result for the **synthetic sample shift** is kept in Postgres. Every analysis calls Gemini first. Only if that live call returns 429, or still returns 503 after the retry, does the sample show the saved result, with a banner giving the time it was made. The API response says `"source": "cache"` instead of `"source": "live"`.
- The first saved result is a real `gemini-3.8-flash` response recorded from the live app on 1 Jan 2027. Each successful live sample run replaces it.
- Each visitor gets 3 analyses in 10 minutes and 8 in a day, so one person cannot use up the Gemini quota. The limit uses a cookie, stored only as a hash and deleted after the window ends. Clearing cookies resets it: the host does not pass on visitor addresses, so the app cannot also limit by network.
- A visitor's own memo and photos are never saved, and never get the sample's lists. They see a clear message and can try again.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without a key, the app stays in demo mode.

To make a live Gemini call, set `GEMINI_API_KEY` in the server environment. Do not put the key in client code or in a `NEXT_PUBLIC_` variable.

```bash
npm test                          # review, retry, and output checks
npm run build && npm run test:e2e # the built app against a fake Gemini, no quota used
```

Without `DATABASE_URL`, the app uses PGlite, a local Postgres that needs no setup.

## Live URL

[https://shift-note.apps.grok.bot](https://shift-note.apps.grok.bot)

Judges can open it with no login. The live app calls Gemini when the server key is set.

## Disclosures

- Next.js, React
- `@google/genai` (Google GenAI SDK)
- `pg` (node-postgres) and `@electric-sql/pglite`
- Hosted on Grok Build, with its Postgres database
- Gemini API, model `gemini-3.8-flash`
- Sample photos drawn with Python Pillow; sample memo spoken with eSpeak NG

## License

Apache-2.0. See [LICENSE](LICENSE).
