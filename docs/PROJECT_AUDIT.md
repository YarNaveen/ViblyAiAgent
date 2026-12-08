# Vibly AI Agent — Project Audit (Phase 0)

Audit date: 2026-12-08 · Repository: `YarNaveen/ViblyAiAgent` (folder `vendor-outreach/`) · Last commit audited: `d113c0b`

This is a read-only audit. No feature, UI or data change was made in Phase 0.

---

## 1. Summary

Vibly is a **working full-stack Next.js application, not only a static frontend**. It has 24 real API routes, a SQLite database, session auth, Google Places discovery, Claude-powered research and drafting, Resend email sending, an inbound-email webhook, a suppression list and an audit log.

The GitHub Pages site (https://yarnaveen.github.io/ViblyAiAgent/) is **not the app**. It is a static, read-only preview that answers `/api/*` calls from a recorded JSON fixture. Nothing on it can discover, send, or save to a server.

The app can be upgraded **incrementally**. The existing screens and most of the domain logic can stay. The main gaps are the backend foundations needed for a real autonomous marketing assistant:

- durable jobs
- a production database
- roles and permissions
- an agent tool runtime with approval gates
- WhatsApp
- server-side voice
- cost tracking
- tests

## 2. Stack

| Layer | Current |
|---|---|
| Framework | Next.js 16.5.0 (App Router, Turbopack), React 19.3.1, TypeScript 5 |
| Styling | Tailwind CSS v4, Plus Jakarta Sans, 10px radius system, gradient KPI components (`components/kpi.tsx`) |
| Icons / art | lucide-react, robot-heads 0.4 (assistant avatar) |
| Database | `node:sqlite` `DatabaseSync`, WAL, file `data/outreach.db` (`DATA_DIR` override) |
| Auth | Own HMAC-signed cookie `vo_session` (30 days, HttpOnly, SameSite=Lax, Secure in prod), scrypt password hashes |
| LLM | `@anthropic-ai/sdk` ^1.17; `lib/llm.ts` `structured()` with JSON-schema output, default model `claude-opus-5-5` |
| Discovery | Google Places API (New) Text Search (`lib/outreach/find.ts`) |
| Website reading | `lib/web.ts` — robots.txt respected, SSRF guards, size/time limits |
| Email out | Resend HTTP API (`lib/outreach/index.ts` `deliver`) |
| Email in | `POST /api/outreach/inbound?secret=…` (JSON or form posts from SendGrid/Mailgun-style webhooks) |
| Background work | In-process loops (`kickDiscovery`, `kickResearch`) inside the web server |
| Voice | Browser Web Speech API only (`components/assistant.tsx` `useVoice`) |
| Posters | Client-side HTML → image (`components/poster/engine.tsx`, `html-to-image`) |
| Tests | **None** |
| CI | `.github/workflows/pages.yml` builds and deploys the static preview only |
| Hosting | `render.yaml` blueprint (Render starter + disk) prepared, **not yet deployed**; GitHub Pages hosts the static preview |

## 3. Folder map

```
vendor-outreach/
  src/app/(team)/        overview, home (assistant), discovery, leads (vendors), demos + sidebar layout
  src/app/login/         sign-in / first-run setup
  src/app/s/[token]/     public sample page for a business
  src/app/join/[token]/  public "send your details" form
  src/app/u/[token]/     public unsubscribe page
  src/app/api/           24 route handlers (see EXISTING_FUNCTIONALITY_MAP.md)
  src/lib/               db, auth, api, config, llm, web, discovery, research, assistant, media, playbooks,
                         demo-art, svg, client, outreach/{index,agent,find}
  src/components/        ui, kpi, assistant (dock + voice), poster engine
  src/demo/              static-preview backend (backend.ts, boot.tsx, fixtures.json)
  scripts/               build-pages, record-demo, seed-public-demos
  public/                demo videos and images
```

## 4. Findings

### 4.1 Works today (real backend, verified in the local app)

- First-run admin setup, sign in, sign out, session check.
- Discovery jobs: create, start, pause, resume and cancel. Each job runs city × category units against Google Places, de-duplicates by `source_ref`, and resumes after a restart.
- Website enrichment: email and social links are read only from the business's own site, with robots.txt respected.
- Research reports: queued, using Claude when a key exists and a rules fallback otherwise. Sources are enforced, so a claim must cite a fetched page.
- Outreach drafting with Claude, using industry playbooks; edit, approve, delete.
- Email sending via Resend: daily limit, suppression check, unsubscribe link.
- Inbound reply handling: intent classification and an auto-drafted reply.
- Public vendor pages (sample, join form with consent, unsubscribe), each reached by a per-lead token.
- Demo media library: upload MP4/WebM/JPG/PNG/WebP up to 200 MB, tag by industry.
- Overview KPIs computed from the database.
- Assistant: a briefing and commands (status, attention, discover, research, draft, best, jobs, pause, resume, explain, send, chat). It uses rule-based intent parsing, with optional LLM intent parsing.
- Audit log rows for setup, sends, vendor details, inbound and other events.

### 4.2 Demo/fallback behaviour (works without keys, but is not real)

Each of these is explicitly labelled `demo` in the data.

- Without `GOOGLE_PLACES_API_KEY`, `demoBusinesses()` returns generated sample businesses.
- Without `ANTHROPIC_API_KEY`, the rules-based research report and template drafts are used.
- Without `RESEND_API_KEY`, sends are recorded but not delivered.

> Risk: demo leads share tables with real leads. Phase 1 must ensure a demo record can never be contacted, and must keep showing it as demo in the UI.

### 4.3 Static preview only (GitHub Pages)

Every screen renders from `src/demo/fixtures.json`, recorded from a local run with the user replaced by "Demo User".

Edits to vendor details are kept in the browser's localStorage. Every action throws "…runs in the full app". The preview contains no secrets and needs none.

### 4.4 Missing for the requested product

| Area | Gap |
|---|---|
| Database | SQLite file; ad-hoc column migrations; no Postgres, no backups, single writer |
| Jobs | No durable queue; long jobs die with the web process (partly mitigated by resume-on-boot); no retries/backoff/dead-letter |
| Agent | No tool-calling agent loop; assistant is intent rules + fixed commands; no plan/approve/execute cycle; no memory model |
| Permissions | One role (any signed-in user can do everything); no RBAC, no per-tool permission policy |
| Approvals | Outreach approval exists for email drafts only; no generic approval queue |
| WhatsApp | Not implemented |
| Voice | Browser speech only; no server STT/TTS, no phone calls |
| Campaigns | No campaign entity, schedule, A/B, or attribution |
| Content | Posters client-side only; no server rendering, no video pipeline, no asset storage beyond local disk |
| Billing | `PLANS` prices hardcoded in `lib/config.ts`; no payments, invoices or entitlements |
| Costs | `llmCostUsd` estimates Claude cost only; no per-tenant cost ledger, budgets or caps |
| Notifications | None (no email/push to team when replies arrive) |
| Reports | No reports/export API |
| Multi-tenant | Single workspace; no organisation/tenant id on rows |
| Observability | `console` only; no structured logs, metrics, tracing, error reporting |
| Tests | None (unit, integration, e2e) |
| Security | No login rate limiting; no CSRF token (relies on SameSite=Lax + JSON); 500 errors return `e.message` to the client; inbound webhook secret is in the query string; no secret rotation; no audit-log immutability |

## 5. GitHub Pages: what must move to a secure backend

GitHub Pages serves static files only. **No secret, database, job or outbound message can live there.** Everything below runs today only in the Next.js server and must be hosted on a real server, such as Render, Railway, Fly.io or a VPS:

- All `/api/*` route handlers.
- The database file and media uploads.
- `ANTHROPIC_API_KEY`, `GOOGLE_PLACES_API_KEY`, `RESEND_API_KEY`, `INBOUND_EMAIL_SECRET` and `SESSION_SECRET`.
- Discovery and research loops, which will become worker processes.
- Inbound webhooks for email now, and later WhatsApp and voice.
- Future: WhatsApp Cloud API tokens, voice provider keys, payment keys.

The Pages site should remain a **marketing/preview showcase** that is clearly labelled as a preview. Optionally, a separately hosted backend could serve the frontend too; one Next.js deploy serves both UI and API, so this is the simplest option.

## 6. Can it be upgraded incrementally?

**Yes.** The recommended path is to keep the current Next.js app as a modular monolith and replace its foundations layer by layer behind existing function signatures:

1. Move `lib/db.ts` to Postgres with real migrations.
2. Move the in-process loops into a worker process with a durable queue.
3. Add RBAC and an approval queue.
4. Add the agent runtime as a new module that calls existing domain functions as permission-checked tools.

Screens keep calling the same `/api/*` routes, so the UI does not need to be rebuilt. See `PROPOSED_ARCHITECTURE.md` and `IMPLEMENTATION_ROADMAP.md`.

## 7. Companion documents

| Document | Purpose |
|---|---|
| EXISTING_UI_INVENTORY.md | Every screen: route, components, real vs mock, data, endpoint, proposal |
| EXISTING_FUNCTIONALITY_MAP.md | Every API route and domain function, with status |
| PROPOSED_ARCHITECTURE.md | Target architecture, agent runtime, voice, data sources |
| DATABASE_DESIGN.md | Postgres schema plan and migration from SQLite |
| SECURITY_PLAN.md | Threats, controls, legal/compliance (India DPDP, TRAI, CAN-SPAM, Meta, Google) |
| INTEGRATION_PLAN.md | Provider adapters, pricing to verify, approval gates |
| IMPLEMENTATION_ROADMAP.md | Phases 1–8 and exact Phase 1 file list |
| TESTING_PLAN.md | Test pyramid, tooling, acceptance gates |
| **ZERO_COST_PLAN.md** | **Product-owner decision: zero cost, Supabase, no billing. Overrides the other docs where they differ** |

## 8. References supplied by the product owner

- Claude tool use — https://docs.claude.com/en/docs/agents-and-tools/tool-use/overview
- Anthropic TypeScript SDK — https://github.com/anthropics/anthropic-sdk-typescript
- Claude streaming — https://docs.claude.com/en/docs/build-with-claude/streaming
- Claude tool runner (beta) — documented in the TypeScript SDK (`client.beta.messages.toolRunner`, `betaZodTool`)
- Browser Use SDK — https://docs.browser-use.com
- ElevenLabs Agents — https://elevenlabs.io/docs/agents-platform/overview
- Deepgram Voice Agent — https://developers.deepgram.com/docs/voice-agent
- WhatsApp Business Platform (Cloud API) — https://developers.facebook.com/docs/whatsapp/cloud-api
- Google Places API policies — https://developers.google.com/maps/documentation/places/web-service/policies
- TRAI advice to commercial senders / TCCCPR 2018 — https://www.trai.gov.in

These URLs are given as entry points. Verify current terms and pricing on each site at decision time.
