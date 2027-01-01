# Shift Note

Shift Note turns a closing manager's voice memo and phone photos into tomorrow's **prep list**, **order list**, and **repair list**. Each line points back to the memo or photo it came from. Nothing is ordered until the owner approves it.

The sample restaurant, vendors, prices, photos, and memo are invented.

## What it does today

- Load a synthetic sample shift in one tap: a closing memo plus a close sheet, invoice, and equipment note.
- Record a memo in the browser or upload audio and photos.
- Call **gemini-3.8-flash** from the server and show Prep, Order, and Repair lists.
- Tap a source on any line to highlight the matching memo sentence or photo.
- If `GEMINI_API_KEY` is missing, run in clearly labeled **demo mode** with sample lists. Demo lists are not a Gemini result.

Owner Approve / Hold / Edit and the action log are scheduled next.

## How Gemini is used

The browser never sees the API key. `POST /api/analyze` sends the memo audio and photos to Gemini with the official `@google/genai` SDK. The model is `gemini-3.8-flash` only. The prompt asks for structured JSON: a transcript, three lists, a source on every line, and any instruction-like sentence flagged instead of followed.

Native audio and image parts are sent inline. A live probe on 1 Jan 2027 confirmed text, image, audio, and combined audio-plus-image input on `gemini-3.8-flash`, so this build does not use a transcription or OCR fallback.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without a key, the app stays in demo mode.

To make a live Gemini call, set `GEMINI_API_KEY` in the server environment. Do not put the key in client code or in a `NEXT_PUBLIC_` variable.

```bash
npm test
```

## Live URL

[https://shift-note.apps.grok.bot](https://shift-note.apps.grok.bot)

Judges can open it with no login. The live app calls Gemini when the server key is set.

## Disclosures

- Next.js, React
- `@google/genai` (Google GenAI SDK)
- Gemini API, model `gemini-3.8-flash`
- Sample photos drawn with Python Pillow; sample memo spoken with eSpeak NG

## License

Apache-2.0. See [LICENSE](LICENSE).
