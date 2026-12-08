# Zero-Cost Plan (product-owner decision, 2026-12-08)

**Decision:** Vibly is built and run with **zero recurring cost**.
- **Database:** Supabase (free plan) is the database.
- **Billing:** there is **no Plans & Billing phase**.

Where this document conflicts with the other docs, this document wins.

## Implementation status (2026-12-08)

Phases 1–6 are implemented in code, all at zero cost:

- **1 Safety:** roles (owner/admin/operator/viewer), sending kill switch (off by default), no simulated sends, rate limits, generic errors with ref ids, consent records, CI (lint, types, tests, audit).
- **2 Data:** Supabase Postgres via `DATABASE_URL` (SQLite fallback), in-process worker, existing local data copied (127 rows).
- **3 Agent:** Claude tool loop with zod-validated tools, per-role tool lists, approval cards that pause and resume; free rule-based assistant also uses approvals. AI budget $0 by default; cost ledger.
- **4 Discovery & WhatsApp:** OpenStreetMap discovery (Nominatim + Overpass) with attribution; wa.me links; optional WhatsApp Cloud API webhook (signed, STOP handling, 24 h window).
- **5 Follow-ups & reports:** follow-up drafts after `FOLLOWUP_DAYS`, CSV export, system status, notifications in the assistant briefing.
- **6 Media:** Supabase Storage when `SUPABASE_SERVICE_ROLE_KEY` is set (else local disk), file type sniffing.

Still needs the owner's own free accounts/keys to go live: Resend (verified domain), WhatsApp number / Cloud API, Supabase service key for storage, and a public host (`PUBLIC_BASE_URL`).

Free-tier limits below were read from the vendors' pricing pages on 2026-12-08. They change, so re-check them before relying on a number.

## 1. Stack

| Need | Zero-cost choice | Free limits (2026-12-08) | Consequence |
|---|---|---|---|
| Database | **Supabase Postgres (Free)** | 500 MB DB, 2 active projects, **paused after 1 week of inactivity** | Plenty for thousands of businesses. If nobody uses the app for 7 days, restore the project from the Supabase dashboard |
| File storage (demo videos) | Supabase Storage (Free) | 1 GB, 5 GB egress / month | Keep demo videos short/compressed; large videos can stay in `public/` |
| Background jobs | **Postgres job table in Supabase** (`FOR UPDATE SKIP LOCKED`) | — | No Redis, no paid worker |
| Worker | Runs **inside the web process** | — | Jobs are saved in the DB and resume whenever the app is running |
| Hosting (dev) | Your own PC (`npm run dev`) | — | Free, always works |
| Hosting (online, optional) | Render **free** web service | Sleeps after 15 min idle (≈1 min to wake), 750 h/month, no free workers or disks | Fine for a team tool; jobs pause while it sleeps and resume on wake. Do **not** use Render's free Postgres (expires after 30 days); use Supabase |
| Showcase | GitHub Pages (exists) | — | Unchanged |
| AI writing/research | **Built-in templates + rules (exists, free) by default** | — | Claude is optional; see §2 |
| Finding businesses | **OpenStreetMap** (Overpass API, free, attribution required) as the free source; Google Places only if you choose to add a key | — | Google Places needs a billing account with a card, so it is not guaranteed free |
| Email sending | Resend (Free) | 100 emails/day, 3,000/month, 3 domains | Daily limit default set to ≤100. Needs a domain you already own (verified in Resend) |
| Inbound email replies | Resend inbound / paste-a-reply (exists) | 1 webhook on Free | OK |
| WhatsApp | Meta Cloud API, **only conversations the business starts** (via a "Chat on WhatsApp" `wa.me` link on the sample page) | 1,000 free service messages per number per month | Free replies to vendors who message first. **Business-initiated marketing templates are charged**, so they are not in the zero-cost plan |
| Voice | Browser speech recognition + speech synthesis (exists) | — | Free; quality depends on the browser (Chrome/Edge best) |
| Posters | Made in the browser (exists) | — | Free |
| Tests / CI | Vitest + GitHub Actions (public repo) | — | Free |

## 2. What the "AI provider plan" means, in plain words

The app has two ways to write messages and research reports:

1. **Template mode (free, default).** Ready-made wording and rules fill in the business name, category and area. It costs nothing, and this is what runs when no AI key is set. It already exists today.
2. **Claude mode (paid per use, optional).** Claude reads the business's website and writes a custom report and message. Anthropic charges for each use, counted in "tokens" (pieces of text).

Rough cost per business, if you ever turn Claude mode on:

| Model | Approx. cost per research report + draft |
|---|---|
| Claude Opus 5.5 (best) | about $0.05–0.10 |
| Claude Sonnet 5.5 | about $0.03–0.05 |
| Claude Haiku 5.5 (cheapest) | under $0.01 |

These are estimates based on roughly 10–20k tokens of text per business. Real cost depends on the website size.

**Zero-cost rule built into the app:**
- The AI budget defaults to **$0**.
- With a $0 budget, the app never calls Claude, even if a key is present. It uses template mode.
- Claude is used only if you set a key **and** a budget above $0.

## 3. Removed or deferred

- **Phase 8 (Plans & Billing): removed.** No payments, checkout or invoices.
- Paid voice (Deepgram/ElevenLabs), paid storage (R2/S3), Redis, paid hosting and paid WhatsApp templates are all out of scope.
- `PLANS` in `src/lib/config.ts` currently feeds the **prices that the outreach messages quote to businesses** (₹499 / ₹1499 / ₹3999). This is sales copy, not billing. It stays unless you decide otherwise.

## 4. Revised phases

| Phase | Goal |
|---|---|
| 1 | Safety foundations: tests, validation, roles, rate limits, approval queue, sending kill switch, provider adapters (mock/free by default), AI budget = $0, safe errors, CI |
| 2 | **Move to Supabase Postgres**, with the job table, the worker inside the web process, and a migration script from SQLite |
| 3 | Agent runtime: chat that plans and asks for approval. Uses Claude when the budget allows, and falls back to the current rule-based assistant at $0 |
| 4 | Free discovery source (OpenStreetMap) + WhatsApp click-to-chat inbound (free service replies) |
| 5 | Campaigns, follow-ups, reply notifications, reports |
| 6 | Voice polish (browser speech) and Supabase Storage for media |

## 5. Supabase setup (you do this; about 5 minutes)

1. In your Supabase organization, click **New project**.
   - Name: `vibly`.
   - Region: **Mumbai (ap-south-1)**.
   - Choose a strong database password.
2. When the project is ready, open **Connect**. Copy the **Session pooler** connection string (it starts with `postgresql://postgres.`).
3. Paste it into `vendor-outreach/.env.local` as `DATABASE_URL=...`, replacing `[YOUR-PASSWORD]` with the password.
4. Do **not** paste the password or the `service_role` key into chat, code or GitHub. `.env.local` is git-ignored.

The app will only ever use this connection string on the server.
