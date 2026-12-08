# Proposed Architecture

**Recommendation: upgrade the existing Next.js app incrementally into a modular monolith with a separate worker process.** Do not rewrite it, do not replace the UI, and do not split into microservices yet.

## 1. Target shape

```
                ┌──────────────── Browser (existing UI, unchanged design) ────────────────┐
                │  Overview · Assistant · Discovery · Vendors · Demos · public s/join/u    │
                └───────────────┬─────────────────────────────────────▲──────────────────┘
                                │ HTTPS (cookie session)               │ SSE (agent stream)
┌───────────────────────────────▼─────────────────────────────────────┴──────────────────┐
│ Next.js web process (Route Handlers)                                                   │
│  auth + RBAC · input validation (zod) · rate limits · approvals API · webhooks         │
│  agent runtime (Claude Messages API, manual tool loop) ── tool registry + policy      │
│  domain modules: discovery · research · outreach · content · campaigns · reports      │
│  provider adapters: llm · places · web · email · whatsapp · voice · storage · payments │
└──────────────┬───────────────────────────┬───────────────────────────┬─────────────────┘
               │ SQL                       │ enqueue                   │ objects
        ┌──────▼──────┐             ┌──────▼──────┐             ┌──────▼──────┐
        │ PostgreSQL  │◄────────────│   Worker    │────────────►│ Object store│
        │ (+ pgvector │   SQL       │ (same repo, │  providers  │ (local→R2/S3)│
        │  optional)  │             │  queue jobs)│             └─────────────┘
        └─────────────┘             └──────┬──────┘
                                    ┌──────▼──────┐
                                    │ Queue        │ Redis + BullMQ  (or pg-boss on Postgres:
                                    │              │ one less service — decision for Phase 1)
                                    └─────────────┘
```

- **One repository, two processes**: `web` (Next.js) and `worker` (Node script sharing `src/lib`).
- **GitHub Pages stays** as the read-only showcase. The real app is deployed to a server host, for example Render, Railway or Fly. The `render.yaml` blueprint already exists.

## 2. Layers

| Layer | Responsibility | Exists today? |
|---|---|---|
| UI | Existing pages and components | Yes (keep) |
| API (Route Handlers) | Auth, RBAC, validation, call domain services, never call providers directly from UI | Partly (no RBAC/zod) |
| Domain services | Discovery, research, outreach, inbound, content, campaigns, approvals, reports | Partly |
| Agent runtime | Plans and executes via tools; pauses for approval; streams | No |
| Provider adapters | One interface per external service; `mock` implementation is the default | Partly (inline in modules) |
| Jobs | Durable, retryable, resumable units of work | No (in-process loops) |
| Data | Postgres, migrations, audit log, cost ledger | No (SQLite) |

## 3. Agent runtime

**Engine.** The engine is the Claude Messages API through `@anthropic-ai/sdk`, with a **manual tool loop**.

The manual loop was chosen over the beta Tool Runner and over Anthropic Managed Agents for two reasons:
- The spec requires a human approval gate before side-effecting tools, so the loop must be able to **pause mid-run, persist state, and resume after a human decision**. A manual loop owns that state.
- The data and the permission policy stay in our database.

The Tool Runner (`client.beta.messages.toolRunner` with `betaZodTool`) can be used for read-only sub-tasks such as research summarisation. Managed Agents was evaluated: it would host the loop and sandbox, but approval pauses and tenant data then live outside our app, so it is not the first choice.

**Model.**
- Default: `claude-opus-5-5`, which is already the app default.
- Cost per million tokens: $4 input, $20 output, $0.20 cache reads.
- Cheaper models (`claude-sonnet-5-5` at $2/$10, `claude-haiku-5-5` at $0.10/$0.50) can be configured **per task type**, for example classifying inbound intent. That is a product-owner decision; nothing is downgraded silently.

**Loop.**
1. A user message, or a scheduled trigger, creates an `agent_run`.
2. Call `messages.stream(...)` with the system prompt (cached), the conversation, and the tool definitions that are **filtered by the caller's role**.
   - Use `strict: true` tool schemas and `tool_choice: auto`. Opus 5.5 rejects forced tool choice.
   - Use adaptive thinking and streaming.
   - Set `eager_input_streaming: true` on client tools, and validate each input with zod before running it.
3. For each `tool_use`:
   - Look up the tool's **policy** (`read`, `write-internal`, `external-side-effect`, `spend`).
   - `read` and `write-internal` tools run immediately and are audit-logged.
   - `external-side-effect` and `spend` tools create an `approval` row, set the run to `waiting_approval`, and stop.
4. `POST /api/approvals/:id/decide` approves, edits or rejects. The worker resumes the run with a `tool_result` describing what actually happened. If a call is rejected, the result says so; it never claims success.
5. Check `stop_reason`: `end_turn`, `tool_use`, `max_tokens` or `refusal`. Then persist messages, usage and costs.

**Tool registry.** Tools are thin wrappers over existing domain functions:

| Tool | Policy | Wraps |
|---|---|---|
| `get_pipeline_status`, `list_leads`, `get_lead`, `get_research` | read | existing queries |
| `start_discovery_job` | spend (Places requests) → approval above a budget threshold | `discovery.createJob` |
| `research_lead` | spend (LLM) | `research.queueResearch` |
| `draft_message` | write-internal | `agent.draftOutreach` |
| `send_message(channel)` | **external-side-effect → always approval for first contact** | channel adapters |
| `schedule_followup` | write-internal (sending still gated) | jobs |
| `create_content(poster/video)` | spend | content module |

There are no generic SQL, filesystem, shell, HTTP or payment tools.

**Prompt-injection defences.**
- Website text, research pages and inbound messages are passed as **data** inside clearly delimited blocks, and never inside the system prompt.
- Tools that send or spend are never auto-approved because of content the model read.
- Outputs are schema-validated.

**Memory.**
- Per-workspace facts are kept in a `memories` table, written only by explicit tools and reviewable in the UI later.
- Secrets, passwords and API keys are never stored there.
- pgvector is optional later.

## 4. Jobs

- Job kinds: `discovery.unit`, `research.lead`, `enrich.website`, `message.send`, `message.followup`, `inbound.process`, `agent.resume`, `content.render`.
- Each job is idempotent: it has an idempotency key, for example `message.send:{messageId}`.
- Retries use exponential backoff, with a dead-letter state that is visible in the UI.
- Pause, resume and cancel are stored in the DB, not in memory.
- Sending is rate-limited per channel and per workspace.

## 5. Business discovery data sources

| Source | Use | Notes |
|---|---|---|
| Google Places API (New) | Primary (already integrated) | Follow Places policies: attribution, caching limits (place IDs may be stored; most other content has retention limits — verify current terms), no scraping of Google Maps pages |
| Business's own website | Enrichment (already integrated) | robots.txt respected (exists), rate-limited, no login/CAPTCHA bypass |
| Business-submitted data (`/join`) | Highest trust; consent captured | Exists |
| CSV import by the user | User-owned lists; user attests lawful basis | New (Phase 2) |
| Licensed directories / data vendors (e.g. JustDial/IndiaMART APIs where officially offered, data brokers) | Optional | Only via official API/contract; evaluate per vendor |
| Browser Use SDK (browser agent) | Optional, last resort, for reading public pages that require JS | Only on sites whose terms allow automation; never to log in, bypass CAPTCHAs, or harvest personal data at scale |

Rules:
- Never invent a phone number or email.
- Every contact field stores its `source` URL and `found_at`.
- Public availability is not consent to marketing.

## 6. Channels

| Channel | Approach |
|---|---|
| Email | Keep Resend behind an `EmailProvider` adapter (SES/Postmark possible). Add a `List-Unsubscribe` header, verify the domain (SPF/DKIM/DMARC), take inbound via a provider webhook with a signature (not a query secret) |
| WhatsApp | **Official WhatsApp Business Platform (Cloud API) only.** Business-initiated messages need approved templates and the recipient's opt-in; free-form replies are allowed within the 24-hour customer service window. Webhook with `X-Hub-Signature-256` verification. No WhatsApp Web automation |
| Voice (assistant) | See section 7 |
| Phone calls (outbound) | Not proposed for first phases. In India, commercial calls fall under the TRAI TCCCPR rules (registration, DLT, DND scrubbing, consent). Revisit only with legal sign-off |

## 7. Voice architecture

| Stage | Today | Proposed |
|---|---|---|
| Speech-to-text | Browser `SpeechRecognition` | Keep as the free default. Optional `VoiceProvider` adapter for server STT (Deepgram streaming) when enabled |
| Text-to-speech | Browser `speechSynthesis` | Keep as default. Optional ElevenLabs/Deepgram TTS with a **generic or licensed voice**, never a cloned celebrity or copyrighted-character voice |
| Conversation | Text agent | The same agent runtime; voice is only an input/output layer, so tools and approvals are identical |
| Full duplex agent | — | Optional later: ElevenLabs Agents or the Deepgram Voice Agent API with our tools exposed through a server webhook and the same approval policy |

Voice provider keys stay server-side. The browser receives short-lived tokens only, where the provider supports them.

> Zero-cost variant (decided 2026-12-08): Supabase Postgres, Postgres job table instead of Redis, worker inside the web process, free hosting. See ZERO_COST_PLAN.md.

## 8. Deployment

| Environment | Where | Data |
|---|---|---|
| Showcase | GitHub Pages (exists) | Fixtures only |
| Dev/staging | Render (blueprint exists) or Railway: web + worker + Postgres + Redis | Mock providers by default |
| Production | Same host, separate project | Real providers only after explicit approval |

Secrets live in the host's secret store. `.env.example` lists names only.
