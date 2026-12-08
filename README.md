# Vibly Vendor Outreach

A separate app for finding local businesses (vendors) and bringing them on board. **It runs at zero cost by default** (see `docs/ZERO_COST_PLAN.md`).

1. **Find vendors:** type of business + area → OpenStreetMap (free; Google Places optional). Public emails are read from each vendor's own website.
2. **Write messages:** free templates by default, or Claude if you add a key and an AI budget. It says it is an AI assistant.
3. **Approve before anything goes out:** every first contact needs a person's approval, and the owner's sending switch is **off** until turned on. Nothing is ever reported as sent unless the provider confirmed it.
4. **Convince them:** each vendor gets a personal page with free sample posters, your demo videos and an optional WhatsApp chat link.
5. **Replies:** incoming replies are drafted for you to review (auto-reply is off unless the owner turns it on). Unsubscribes and "STOP" are honoured immediately.
6. **Collect details:** vendors fill in their business, products and contact details, with consent records kept.

## Run

```bash
npm install
npm run dev        # http://localhost:3100
npm test           # safety tests (temporary local database, fake AI, no network)
npm run typecheck
```

The first visit asks you to create the owner account. Then add the demo videos in `public/` to the library with `npm run seed:demos`.

## Setup

Copy `.env.example` to `.env.local`. Every key is optional.

| Key | What it turns on | Cost |
|---|---|---|
| `DATABASE_URL` | Supabase Postgres (Session pooler URI). Without it: local SQLite in `data/` | Free tier |
| `DISCOVERY_SOURCE` | `osm` (default), `google_places` or `demo` | OSM free |
| `OUTREACH_SENDING_ENABLED` | Starting value of the sending switch (owner can change it in the app) | – |
| `RESEND_API_KEY`, `OUTREACH_FROM`, `OUTREACH_ADDRESS` | Real email from your verified domain | Resend free tier |
| `WHATSAPP_NUMBER` | Free wa.me "Chat with us" links | Free |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Official WhatsApp Cloud API replies within 24 h | Service replies free |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Media in Supabase Storage (server only). Without it: local disk | Free tier |
| `ANTHROPIC_API_KEY` + `AI_BUDGET_USD` > 0 | Claude mode (agent with approvals). A claude.ai subscription does not cover API usage | **Paid, optional** |
| `INBOUND_EMAIL_SECRET` | Replies arrive automatically (header `x-inbound-secret`) | – |
| `PUBLIC_BASE_URL` | Correct links in emails; also lets the worker send the approved queue | – |

Moving existing local data to Supabase: `node scripts/migrate-sqlite-to-postgres.mjs` (dry run), then add `--apply`. Safe to re-run.

## Rules built in

- Roles: owner, admin, operator, viewer. Only the owner changes settings and the team; viewers only look.
- Sending kill switch, daily cap, approval for first contact, suppression lists for email and phone, sample data never contacted.
- The AI agent only has app tools allowed for the person using it; sending always becomes an approval card. Website and customer text is treated as untrusted data.
- Login and public endpoints are rate-limited; errors show a reference id, never internal details; everything important is in the audit log; AI spend is in a cost ledger.
- Discovery data © OpenStreetMap contributors (ODbL), requests are spaced and cached.

## Deploy

Any Node host works; with `DATABASE_URL` set the data lives in Supabase, so no persistent disk is needed. The background worker (discovery, research, follow-ups, queue) runs inside the server process; set `VIBLY_WORKER=off` to disable it.

## Web preview (GitHub Pages)

Every push to `main` publishes a browser-only preview to https://yarnaveen.github.io/ViblyAiAgent/ (`.github/workflows/pages.yml`). It shows the same UI with recorded sample data (`src/demo/fixtures.json`) answered in the browser, so actions like sending messages are switched off there.

- Rebuild locally: `node scripts/build-pages.mjs` (output in `out-pages/`).
- Refresh the sample data from a running local app: `DEMO_EMAIL=... DEMO_PASSWORD=... node scripts/record-demo.mjs`.
