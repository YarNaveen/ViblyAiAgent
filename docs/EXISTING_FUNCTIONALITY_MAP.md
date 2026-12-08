# Existing Functionality Map

The status column uses three values:
- **Real**: works against the database and providers.
- **Real + demo fallback**: works for real when the provider key is set, and otherwise returns labelled demo data.
- **Preview**: the GitHub Pages fixture only.

All team routes are wrapped in `authed()` from `lib/api.ts`. Public routes use `open()`.

## 1. API routes (24)

| Method & path | Handler → domain | Status | Notes / gaps |
|---|---|---|---|
| POST `/api/auth/setup` | `auth.ts` create first admin | Real | Works only while no users exist |
| POST `/api/auth/login` | scrypt verify → `vo_session` cookie | Real | **No rate limit / lockout** |
| POST `/api/auth/logout` | clear cookie | Real | Stateless sessions, so a token cannot be revoked server-side |
| GET `/api/auth/me` | current user | Real | No role/workspace |
| GET `/api/overview` | aggregates | Real | Includes demo rows |
| GET `/api/assistant/briefing` | `assistant.briefing()` | Real | Template text from live counts |
| POST `/api/assistant/chat` | `assistant.command()` | Real | Rule intents + optional `parseLLM`; not a tool-using agent |
| GET/POST `/api/discovery` | list / `createJob` | Real + demo fallback | In-process loop |
| GET/POST `/api/discovery/[id]` | job detail / start, pause, resume, cancel | Real | |
| GET `/api/leads` | list by status + search | Real | |
| GET/PATCH/POST `/api/leads/[id]` | detail / edit contact / log reply, send manual reply | Real | Email only. The message "Contact them by phone or WhatsApp" is advice to the user; no WhatsApp integration exists |
| POST `/api/leads/search` | `runSearch` (quick Places search) | Real + demo fallback | |
| POST `/api/leads/draft` | `draftForLeads` → `agent.draftOutreach` | Real + demo fallback | Claude JSON-schema output |
| POST `/api/leads/approve` | `approveAndSend(ids)` or `sendQueued()` | Real (+ no-send fallback without Resend) | Daily limit `OUTREACH_DAILY_LIMIT` (40) |
| PATCH/POST/DELETE `/api/leads/messages/[id]` | edit / approve-queue / delete draft | Real | `approved_by` not stored on the message |
| POST `/api/research` | `queueResearch` | Real + demo fallback | In-process queue, `recoverResearch` on boot |
| GET/POST `/api/media` | list / upload (≤200 MB, type whitelist) | Real | Local disk |
| PATCH/DELETE `/api/media/[id]` | edit / delete | Real | |
| POST `/api/outreach/inbound?secret=` | `handleInbound` | Real | Secret in query string; matches by sender email only |
| GET `/api/public/lead/[token]` | public-safe lead + demos | Real | Token never expires |
| POST `/api/public/lead/[token]/unsubscribe` | `suppress(email)` | Real | Email only |
| POST `/api/join/[token]` | save `vendor_details` with consent=true | Real | Consent stored as a boolean, not a versioned record |

## 2. Domain modules (`src/lib`)

| Module | Key functions | Status |
|---|---|---|
| `db.ts` | schema bootstrap, `ADDED_COLUMNS` migrations, `all/get/run/insert/update`, `uid`, `now`, `parseJson`, `audit` | Real (SQLite) |
| `config.ts` | `env`, `PLANS` (₹499 / ₹1499 / ₹3999, hardcoded) | Real; plans are static content |
| `auth.ts` | `hashPassword`, `verifyPassword`, HMAC session tokens, `sessionCookie`, `currentUser` | Real |
| `api.ts` | `authed`, `open`, `body`, `str`, `HttpError`, `ok`, `fail` | Real. **`fail` returns `e.message` on 500**, which leaks internal errors |
| `llm.ts` | `structured()` (beta Messages, JSON schema, ephemeral cache on system, effort, server fallback), `llmCostUsd` | Real; cost uses Opus 5.5 prices |
| `web.ts` | `safeUrl` (SSRF), robots.txt, `readPage` | Real |
| `outreach/find.ts` | `searchPage` (Places Text Search), `findBusinesses`, `enrich` (email/socials from own site), `demoBusinesses` | Real + demo fallback |
| `outreach/agent.ts` | `draftOutreach`, `decideReply` (+ demo variants) | Real + demo fallback |
| `outreach/index.ts` | `runSearch`, `draftForLeads`, `renderEmail`, `deliver` (Resend), `sendQueued`, `approveAndSend`, `sendReply`, `handleInbound`, `suppress`, `isSuppressed`, `baseUrl`, `leadByEmail` | Real |
| `research.ts` | `queueResearch`, `kickResearch`, `recoverResearch`, `aiReport`, `rulesReport`, `enforceSources` | Real + demo fallback |
| `discovery.ts` | `createJob`, `controlJob`, `kickDiscovery`, `runUnit` | Real + demo fallback |
| `assistant.ts` | `snapshot`, `briefing`, `TOPICS`, `parseRules`, `parseLLM`, `command` | Real (rule engine) |
| `playbooks.ts` | 7 industry playbooks | Static content |
| `media.ts` | media types, size limit, `mediaView`, disk paths | Real |
| `demo-art.ts`, `svg.ts` | generated placeholder art | Static |
| `client.ts` | `api()`, `useApi()` fetch helpers | Real |

## 3. Background processing

| Loop | Trigger | Durability |
|---|---|---|
| Discovery units | `kickDiscovery()` on job start and on module load | Resumes `running` jobs after restart; no retry/backoff policy beyond the code; one process only |
| Research queue | `kickResearch()` on enqueue; `recoverResearch()` resets stuck rows | Same |
| Sending | Synchronous inside the approve request; `sendQueued` drains up to the daily limit | No retry on provider failure (marked `failed`) |

## 4. Data written today (SQLite tables)

The tables are `users`, `leads`, `lead_messages`, `outreach_suppressions`, `vendor_details`, `demo_media`, `audit_logs`, `discovery_jobs` and `research_reports`. See DATABASE_DESIGN.md for the full current and target schema.

## 5. Static preview (GitHub Pages)

| Piece | Behaviour |
|---|---|
| `scripts/record-demo.mjs` | Signs in to a local run, records `/api/*` GET responses and assistant answers into `src/demo/fixtures.json`, anonymises the user |
| `scripts/build-pages.mjs` | Copies the app, removes `src/app/api`, `join`, `s`, `u`, swaps `demo/boot.tsx` for a fetch interceptor, builds with `STATIC_EXPORT=1`, basePath `/ViblyAiAgent` |
| `src/demo/backend.ts` | Answers GETs from fixtures; vendor edits kept in localStorage; every action throws `DemoError("…runs in the full app")` |
| `.github/workflows/pages.yml` | Builds and deploys on push to `main` |

The preview never makes a network call to a provider and contains no secrets. It cannot become the production app.
