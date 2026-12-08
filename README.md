# Vendor Outreach

A separate app for finding local businesses (vendors) and bringing them on board:

1. **Find vendors:** type of business + area → Google Places. Public emails are read from each vendor's own website.
2. **Send messages:** AI writes a short, honest first email (it says it is an AI assistant). You approve each batch before anything is sent.
3. **Convince them:** each vendor gets a personal page with free sample posters showing their name, plus your **demo videos**.
4. **AI handles replies:** it answers questions with your real prices, sends interested vendors the details form, stops when asked, and passes anything unclear to you.
5. **Collect details:** vendors fill in their business, products, prices, offers and contact details. You see them on the vendor and can download them.

It runs on its own (port 3100), with its own database (`data/outreach.db`) and team login. It does not change the main MarketMitra app in `../web`.

## Run

```bash
npm install
npm run dev        # http://localhost:3100
```

The first visit asks you to create the first team account. Then, with the app run at least once, add the demo videos in `public/` to the library:

```bash
npm run seed:demos
```

## Setup

Copy `.env.example` to `.env.local`. Without keys, everything runs in demo mode: sample businesses, simulated sending and template messages.

| Key | What it turns on |
|---|---|
| `GOOGLE_PLACES_API_KEY` | Finding real businesses |
| `RESEND_API_KEY`, `OUTREACH_FROM` | Real email from your verified domain |
| `OUTREACH_ADDRESS` | Your postal address in every email (required for real outreach) |
| `ANTHROPIC_API_KEY` | Claude-written messages and replies |
| `INBOUND_EMAIL_SECRET` | Replies arrive automatically (SendGrid Inbound Parse, Mailgun routes or JSON webhook) |
| `PUBLIC_BASE_URL` | Correct links in emails once deployed |

Upload your best promo videos on **Demo videos**. Each vendor's page shows up to 3, matched to their type of business.

## Rules built in

- Every email has your company, address and an unsubscribe link (plus one-click unsubscribe). Unsubscribed addresses are never emailed again.
- First-contact emails are capped per day. Nothing is sent without your approval.
- Vendors with no public email are marked for manual contact: you can open the message in WhatsApp and send it yourself. The app never sends automated WhatsApp messages to people who have not opted in.

## Deploy (hosted dev link)

The app keeps its data in a SQLite file, so it needs a host with a persistent disk. `render.yaml` sets this up on Render:

1. Render dashboard → **New → Blueprint** → choose this repo.
2. Fill in `PUBLIC_BASE_URL` (the `onrender.com` address Render gives you) and any API keys you have. Missing keys run in demo mode.
3. After the first deploy, open the Render shell and run `npm run seed:demos` to add the demo videos to the library.

## Web preview (GitHub Pages)

Every push to `main` publishes a browser-only preview to https://yarnaveen.github.io/ViblyAiAgent/ (`.github/workflows/pages.yml`). It shows the same UI with recorded sample data (`src/demo/fixtures.json`) answered in the browser, so actions like sending messages are switched off there.

- Rebuild locally: `node scripts/build-pages.mjs` (output in `out-pages/`).
- Refresh the sample data from a running local app: `DEMO_EMAIL=... DEMO_PASSWORD=... node scripts/record-demo.mjs`.
