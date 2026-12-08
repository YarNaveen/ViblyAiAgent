# Phase A: Implementation Audit and Gap Report

Date: 2026-12-08 · Code audited: commit `44744ef` (`main`, clean working tree) · Database: Supabase project `vibly` (live).

Method: read every API route, library module, worker and UI page. Queried the live Supabase database. Probed the external services the code depends on. No code or data was changed.

## Headline findings

1. **No real AI has ever run in this app.** No Claude key is configured and the AI budget is $0, so every "AI" output so far came from templates or rules. That covers messages, replies, research reports and the assistant. The Claude agent loop exists in code, but it has only been tested against a fake client, never the real API.
2. **Every vendor in the database is sample data.** All 47 leads are marked sample (43 from the demo generator, 4 created by hand as samples). There are 0 real businesses, 0 real emails and 0 real phone numbers.
3. **The 3 "sent" messages were simulated.** They are from before the honesty fix: their provider id is literally `simulated`. No message has ever reached a real inbox.
4. **Free business discovery does not work reliably today.**
   - The main public OpenStreetMap Overpass server refused our test with HTTP 502. Its notice says automated use should run its own Overpass instance.
   - Two alternative public servers returned internal errors.
   - Nominatim (place lookup) works.
   - Even when Overpass works, OSM rarely has phone numbers or emails for small Indian businesses.
5. **Security: Row Level Security is OFF on all 16 tables in Supabase.**
   - The app connects as the database owner, so it is not affected.
   - However, Supabase's public Data API can read and write any table without RLS using the project's anon key, which Supabase treats as non-secret. That includes the `users` table with password hashes and all audit logs.
   - Fix: enable RLS on every table, with no policies; the app's server connection bypasses RLS. **Recommended before anything else; needs your approval.**

## 1. Genuinely functional (verified)

| Feature | Evidence |
|---|---|
| Supabase Postgres as the database | Live queries, 127 rows migrated, pages load from it |
| Team login, sessions, sign-out-everywhere | Login works on Supabase; session versioning |
| Roles and permissions (owner/admin/operator/viewer) | Enforced on every API route; tests |
| Sending kill switch (off by default), daily cap, approvals before sending | Tests; held messages stay "approved", never shown as sent |
| Never reports a send that a provider didn't confirm | `deliver()` only returns sent on provider acceptance; tests |
| Unsubscribe and suppression (email + phone) | Public unsubscribe page, suppression checks before sending; tests |
| Vendor public pages: sample poster page `/s/…`, details form `/join/…`, unsubscribe `/u/…` | Working; details form stores data and consent records with exact wording |
| Deterministic poster rendering (name, headline, colours) | Client-side renderer draws exact text; no AI involved |
| Demo video library (upload, store, match to industry) | Real files you uploaded; local disk (Supabase Storage needs a key) |
| Rate limiting, generic errors with ref ids, audit log, cost ledger table | Tests; ledger exists but has 0 rows because no paid call has happened |
| Website reading for research (robots.txt, private-address blocking, size limits) | Code and SSRF tests; only exercised on sample businesses without websites |
| CI: lint, typecheck, 32 tests, dependency audit | Runs on push |
| Nominatim geocoding | Live probe returned 200 |

## 2. Partially functional

| Feature | What works | What's missing |
|---|---|---|
| **Claude agent runtime** | Real tool-calling loop on the official SDK. Validated tools filtered by role. Approval cards that pause and resume. Budget cap and cost recording | Never run with a real key. No streaming. No long-term memory. No cancel. No retries. One generalist agent, no specialists. History limited to the last 6 turns |
| **Free assistant (template mode)** | Answers with live database numbers (status, priorities) and creates approval cards | It is **rule-based, not AI**. The sidebar says "Live" and the header says "Your AI outreach agent", which is misleading in this mode |
| **Discovery** | Job queue with pause/resume, dedupe, filters, Google Places code path, OSM code path, attribution | OSM unreliable (above). Google Places needs a paid key (never tested). Demo generator still available |
| **Research and qualification** | Reads the business's own website. Rules-based gaps and fit score. Claude research prompt marks text as untrusted and separates verified from assumed | All 11 reports were made by the rules engine on sample businesses ("uses simple rules"). The Claude path has never run. No contact-verification confidence or "date verified" field |
| **Email (Resend)** | Send adapter, one-click unsubscribe headers, inbound reply webhook (Svix signature or secret) | No key or domain, never sent a real email. No delivery, bounce or complaint event tracking. No DNS (SPF/DKIM/DMARC) guidance screen. Statuses are only draft/approved/sent/failed (no accepted vs delivered) |
| **WhatsApp** | Free wa.me links. Official Cloud API text send inside the 24-hour window. Signed webhook, STOP handling | Never connected. No template messages (needed to start conversations). No delivery/read status tracking. Opt-in consent captured but not enforced as a send rule |
| **Follow-ups** | Follow-up drafts after N days, through approval | Template text unless Claude is on. No multi-step sequences |
| **Reports** | Overview numbers, vendor CSV export, system status | No proposals, conversions, projects, creative status, delivery rates or provider usage reports. The assistant can answer only a fixed set of status questions |
| **Voice** | Browser speech: Chrome's speech recognition in, the browser's built-in voices out, mute toggle | Robotic built-in voices. Chrome sends audio to Google for recognition. No barge-in. No push-to-talk. Transcripts not saved. No speed or voice settings. Talks to the rule-based assistant, not a real agent |
| **Background worker** | Runs inside the web server every 60 s: discovery, research, follow-ups, queue | Not durable: no retries, backoff, dead-letter, idempotency keys or cancellation. Stops when the server stops. Only one server instance is safe |
| **Media storage** | Supabase Storage adapter | No service key set, so files are on local disk (lost on most hosts) |

## 3. Mock, simulated or not implemented

| Item | Status |
|---|---|
| Template message writer (`draftOutreach` fallback) | Template; labelled in the setup panel, but the drafts themselves aren't marked "template" |
| Reply handling without AI (`demoDecide`) | Keyword rules |
| Rules research engine | Rules; the report text says so |
| Sample business generator (`DISCOVERY_SOURCE=demo`) | Invented names (no contacts); clearly marked "(sample)" |
| 3 historical "sent" messages with id `simulated` | Simulated; to be relabelled or removed with your approval |
| 13 specialist agents | **Not implemented** (one generalist agent only) |
| Streaming responses, cancel/resume of tasks, long-term memory | **Not implemented** |
| Marketing strategy, campaign ideas, social content | **Not implemented** (only research gaps and suggested services) |
| AI image, AI video, video editing, brand asset kit | **Not implemented** (deterministic poster preview only; nothing is saved as a deliverable) |
| Creative pipeline (brief → QA → review → revisions → delivery) | **Not implemented** |
| Proposals, customer approval, payments, projects, delivery | **Not implemented** (no tables, no screens) |
| Customer support agent | **Not implemented** |
| Natural voice (ElevenLabs/Deepgram), barge-in | **Not implemented** |
| Email delivery/bounce/complaint tracking; WhatsApp templates and delivery status | **Not implemented** |
| Durable jobs (retries, dead-letter, recovery) | **Not implemented** |
| Supabase RLS | **Off** (security gap) |

## Misleading UI to fix (Phase B)

- The sidebar "Live" badge on Assistant, the header "Your AI outreach agent" and the chat persona "Mitra, the AI assistant" all imply AI while it is rule-based.
  - Fix: show "AI not configured: rule-based helper" until a real provider is connected.
- Message history shows "AI · first message" for template-written drafts.
  - Fix: label them "Template".
- The 3 old messages tagged `simulated` still show as "sent".
  - Fix: relabel them "simulated (never delivered)".
- The research overview says "We had only its public listing", but for sample businesses there was no listing.

## What a real agent needs from you (decisions and accounts)

The "zero cost" rule and "real AI agent" conflict at exactly these points. Nothing below will be turned on without your approval.

### 1. AI provider (required for a real agent)

- **What's needed:** an Anthropic Console API account with prepaid credits, plus `ANTHROPIC_API_KEY` in `.env.local`. A claude.ai subscription does not include API usage.
- **Estimated cost per action,** from the list prices in `src/lib/config.ts`. Real usage will vary:

  | Action | Claude Opus 5.5 | Claude Haiku |
  |---|---|---|
  | One assistant turn with tools (~6k tokens in, 0.5k out) | ~$0.03 | well under $0.01 |
  | Researching one business (~15k in, 1.5k out) | ~$0.09 | ~$0.003 |

- **Spending:** the app enforces a monthly cap that you set. Typical development use would be a few dollars a month at a $5–10 cap.

### 2. Business discovery source

Choose one:
- **(a) Google Places API.** Paid per request, needs a Google Cloud billing account. It is the best source for phone numbers and websites, and it allows storing place IDs, not bulk caching.
- **(b) Our own Overpass server.** Free software, but needs a server with a lot of disk space.
- **(c) OSM public servers.** Free but unreliable, as found above.
- **(d) CSV import of businesses you already have rights to contact.**

### 3. Email

A Resend account (free tier) and a domain you control for SPF/DKIM/DMARC.

### 4. WhatsApp

A Meta Business account, WhatsApp Business Platform number and approved templates. Business-initiated template messages are charged by Meta per conversation or message.

### 5. Voice

Free browser voices (current), or a paid provider such as ElevenLabs or Deepgram (per character or minute).

### 6. Creative generation

AI image and video providers are all paid per generation. Deterministic posters can stay free.

### 7. Payments (Phase H)

A payment gateway such as Razorpay or Stripe, in test mode first.

## Recommended next step

1. **Approve the RLS fix now.** It is a one-time database change with no cost and no behaviour change for the app.
2. **Phase B:** real Claude integration.
   - Provider-independent adapter with streaming.
   - Honest "AI not configured" state, replacing the misleading labels.
   - Cancellable, persisted tasks.
   - A real end-to-end test against the API with a small cap (for example $2). This needs your API key and your approval of the spend.

---

## Progress after Phase A (2026-12-08)

**Security fix (done).** Row Level Security is on for all 17 tables in Supabase, and the app switches it on for any new table at start-up. The app still works, because it connects as the table owner.

### Phase B: real AI runtime (done, except the live API test)

- **Provider layer.** `src/lib/ai/` contains a provider interface and an Anthropic adapter using the official SDK, with streaming, retries and timeouts. Adding Cohere or another provider means writing one adapter file. Fake providers can only be installed inside automated tests.
- **Agent runtime.**
  - The model plans and calls several tools in one task (up to 12 steps). Inputs are validated, and tools are filtered by role.
  - Read-only tools are retried once if they fail.
  - Approval cards pause the task, and a rejection is reported as a rejection.
  - Every step is saved. Tasks can be **stopped** (the Stop button, or Settings) and **resumed** by saying "continue".
  - An AI failure is reported as a failure, never silently replaced.
- **Streaming.** `/api/assistant/chat` streams text, live tool steps and approval requests (server-sent events).
- **Conversation memory.** Turns are saved server-side (`chat_turns`), so the agent remembers earlier messages in a conversation.
- **Honest labels.**
  - The sidebar shows "AI on" or "AI off".
  - The assistant header shows the real state, and each reply is tagged "AI" or "Rule-based · AI not on".
  - The start-up animation shows the real AI state.
  - Template drafts are labelled "Template message (AI off)"; old records were relabelled in the database, nothing deleted.
  - The template email no longer claims "I'm an AI assistant".
- **Settings page.**
  - AI provider status and setup steps.
  - Monthly budget (owner only) and cost estimates before enabling.
  - Sending switch and auto-reply switch.
  - Connected services and recorded spend.
  - Recent AI tasks with Stop.
- **Tests.** 44 automated tests, including the real chat endpoint over SSE, cancel and resume, approval pause, budget stop and no silent fallback.

**Not yet verified:** a real call to the Claude API. It needs `ANTHROPIC_API_KEY` in `.env.local` and a budget above $0 in Settings.

## FRIDAY on Gemini + Groq (2026-12-08)

**Data.**
- RLS is on for all 17 tables plus the 6 new `archive_*` tables.
- The sample data was moved to `archive_*` tables and then removed from the live tables in one transaction: 47 sample leads, 6 messages (including the 3 simulated sends), 11 research reports, 1 vendor detail and 4 sample discovery jobs.
- No real vendor records existed.

**AI brain (src/lib/ai).**
- **Primary:** Gemini via `@google/genai`.
  - `gemini-3.5-flash` for agent turns and drafts; `gemini-3.5-flash-lite` for classification, research and reply triage.
  - The 2.5 models are closed to new keys (Google answers 404).
- **Fallback:** Groq via `groq-sdk`, `openai/gpt-oss-120b`. `llama-3.3-70b-versatile` is not offered on this Groq account.
- **History format.** History is provider-neutral, so a task can move from Gemini to Groq mid-run.
  - Gemini 3 thought signatures are replayed unchanged.
  - Tool steps from another provider are given to Gemini as text notes.
- **When the fallback takes over:**
  - Gemini rate-limited (429) or overloaded (503).
  - Gemini doesn't answer within 45 s, or its stream stalls. This includes a watchdog for streams that hang.
  - It never takes over after text was already shown, so nothing is said twice.
- **Cost and limits.**
  - Free tiers record $0 in the cost ledger and are limited by `AI_DAILY_REQUEST_CAP`.
  - Paid providers still use the monthly $ budget.
- **Prompt rules.** The agent's system prompt forbids asking for secrets in chat, offering actions it can't do, and markdown.

**Voice.**
- `/api/voice/transcribe` uses Groq Whisper `whisper-large-v3-turbo`: signed-in users only, 8 MB cap, 40 clips per 10 minutes, audio not stored.
- The mic records with MediaRecorder; press again to stop, with a 45 s maximum. Without Groq it falls back to the browser's recogniser.
- Replies are spoken in Indian English when the browser has such a voice; the mute toggle is remembered.

**Executive briefing.** "Wake FRIDAY" compiles live Supabase numbers and speaks them. Browsers only allow speech after a click.

**Discovery.**
- New source: Google Search grounding via Gemini, with the source URL saved on each lead.
- Contacts are checked on the business's own website (fetch + Cheerio: `tel:` links and Indian number patterns, plus emails).
- Each lead stores `contact_confidence` (`verified_on_site`, `listing`, `search_only` or `none`) and `verified_at`.
- **Live result:** this Gemini key has no Google Search grounding quota. Google answers "exceeded your current quota" on every model, while plain Gemini works. Discovery jobs therefore fail with a plain explanation and nothing is invented.
- **To enable it:** turn on billing for the Google AI Studio project, or add `GOOGLE_PLACES_API_KEY`, or set `DISCOVERY_SOURCE=osm`.
- **Before showing grounded results to customers,** review Google's grounding terms (display of search suggestions, storage of results).

**Health.**
- `/api/system/health` and Settings → Service health make real checks:
  - Gemini: a tiny generation.
  - Groq: the model list, confirming the chat and Whisper models exist.
  - Grounding: a probe at most every 6 h.
  - Resend: the domains list.
  - WhatsApp: configuration only.
- Results are cached for 60 s. No secrets are returned.

**Verified live (free tier).**
- Gemini: tool call plus continuation, and JSON output.
- Groq: tool call plus continuation, and JSON output.
- Gemini continuing from a Groq tool step.
- A real chat in the UI where Gemini hit its quota mid-task and Groq finished correctly.
- Whisper transcription of a spoken clip through the real route.

**Still open.**
- Resend has no verified sending domain and `OUTREACH_FROM` is unset, so email stays held. The sending switch stays off.
- WhatsApp Cloud API is not configured.

## Claude as the primary AI (2026-12-08)

- `AI_PROVIDER=anthropic`: agent chat and drafts on `claude-opus-5-5`, fast structured work on `claude-haiku-5-5`, business discovery by Claude web search on `claude-sonnet-5-5` (`claude_search`).
- Claude is paid. It runs only while the monthly AI budget (Settings) has money left. At $0 it is shown as "connected but paused", and the free Gemini/Groq chain answers instead. Claude discovery refuses with a clear message and makes no call.
- Web-search fees ($0.01 per search) are recorded in `cost_ledger` (`unit = web_search`) and count toward the monthly budget. A `start_discovery` that uses Claude needs a person's approval.
- Voice input stays on Groq Whisper, because Claude has no speech-to-text. Email sending still needs a verified Resend domain and `OUTREACH_FROM`.
- Measured live: an Opus agent turn costs about $0.002 for a short tool step. A Haiku classification costs about $0.00003. A web-search run (2 searches, 3 businesses) cost $0.111.
