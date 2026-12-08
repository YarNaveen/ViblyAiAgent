# Implementation Roadmap

Each phase ends with passing tests, a short written report, and **product-owner approval before the next phase starts**.

The UI design is preserved throughout. The only UI work allowed is a small addition that a phase needs, such as an approval card or a badge, and each one is listed and approved first.

| Phase | Goal | Main deliverables | External cost |
|---|---|---|---|
| **0** | Audit (this) | 9 docs in `/docs` | None |
| **1** | Safety foundations on the current stack | Tests, validation, RBAC, rate limits, approval queue, sending kill switch, provider adapters (mock default), cost ledger, safe errors, CI | None (mocks) |
| **2** | Production data and jobs | Postgres + migrations, SQLite→Postgres script, worker process, durable queue, hosted staging (web + worker + DB) | Hosting + DB (+ Redis if BullMQ) — **approval** |
| **3** | Agent runtime | Claude manual tool loop, tool registry with policies, streaming chat (SSE) into the existing Assistant UI, approval cards in the thread, conversation persistence, budgets | Claude tokens (already used today) |
| **4** | WhatsApp (official) | WhatsApp adapter (mock → Meta Cloud API), templates, opt-in capture, webhooks, 24-hour window logic | Meta per-message fees — **approval** |
| **5** | Campaigns & follow-ups | Campaign entity, sequences, scheduling, reply notifications, reports/export, bounce/complaint handling | None beyond the existing providers |
| **6** | Voice upgrade | Optional server STT/TTS adapters (Deepgram/ElevenLabs), generic licensed voice, same tools/approvals | Per-minute fees — **approval** |
| **7** | Content generation | Server-side poster rendering, asset storage (R2/S3), optional video pipeline | Storage (+ any render service) — **approval** |
| **8** | Plans, billing, multi-workspace | `plans` table replaces `PLANS`, hosted checkout (Razorpay/Stripe) in test mode, entitlements, workspace invites | Payment fees — **approval before live mode** |

## Phase 1 — exact files

Scope: Phase 1 does not change existing behaviour, apart from the safety fixes listed. It does not change the UI and does not add a paid service. It stays on SQLite, and new tables use the same `db.ts` bootstrap so the Phase 2 Postgres move maps 1:1.

### Create

| File | Purpose |
|---|---|
| `vitest.config.ts` | Test runner config (node environment, path alias `@/`) |
| `tests/setup.ts` | Temp `DATA_DIR` per test run, mock providers forced |
| `tests/unit/auth.test.ts` | Hashing, session tokens, cookie flags |
| `tests/unit/web.test.ts` | `safeUrl` SSRF cases, robots handling |
| `tests/unit/outreach.test.ts` | Suppression, daily limit, demo-lead guard, kill switch, approved_by |
| `tests/unit/approvals.test.ts` | Approval lifecycle, permission checks |
| `tests/unit/rbac.test.ts` | Role matrix |
| `tests/integration/api.test.ts` | Route handlers called directly with `Request` objects: auth, leads, approve, inbound, public routes |
| `src/lib/validate.ts` | zod helpers for route bodies (`parseBody(req, schema)`) |
| `src/lib/rbac.ts` | Roles, permission matrix, `can(user, action)` |
| `src/lib/rate-limit.ts` | Fixed-window limiter (SQLite table now, Redis/Postgres later) |
| `src/lib/flags.ts` | `OUTREACH_SENDING_ENABLED`, `PROVIDER_*` modes, read-only `systemStatus()` |
| `src/lib/approvals.ts` | `requestApproval`, `decide`, `listPending` |
| `src/lib/costs.ts` | `recordCost`, `sumCosts`, budget check |
| `src/lib/providers/types.ts` | Adapter interfaces (LLM, Places, Email; WhatsApp/Voice/Storage/Payment stubs) |
| `src/lib/providers/index.ts` | Chooses mock or real per flags + env |
| `src/lib/providers/llm/anthropic.ts`, `llm/mock.ts` | Wraps the current `structured()`; mock returns schema-valid fixtures |
| `src/lib/providers/email/resend.ts`, `email/mock.ts` | Moves `deliver()` here; mock records to an outbox table |
| `src/lib/providers/places/google.ts`, `places/mock.ts` | Moves `searchPage`; mock = current `demoBusinesses` |
| `src/app/api/approvals/route.ts` | `GET` pending approvals |
| `src/app/api/approvals/[id]/route.ts` | `POST` approve/reject (role-checked, audited) |
| `src/app/api/system/status/route.ts` | Provider modes, kill-switch state, queue health (admin only; no secrets) |
| `src/app/api/auth/invite/route.ts` | Owner/admin invites a teammate with a role |
| `.github/workflows/ci.yml` | Lint, typecheck, tests, `npm audit --audit-level=high` on PRs and pushes |

### Modify

| File | Change |
|---|---|
| `package.json` | Add `vitest`, `zod` (+ `@vitest/coverage-v8`); scripts `test`, `test:watch`, `typecheck` |
| `.env.example` | Add `OUTREACH_SENDING_ENABLED=false`, `PROVIDER_LLM/PLACES/EMAIL=mock`, `LOGIN_RATE_LIMIT` |
| `src/lib/db.ts` | New tables: `approvals`, `cost_ledger`, `sessions`, `rate_limits`, `email_outbox` (mock), `consents`. New columns: `users.role`, `lead_messages.approved_by/approved_at`. All additive |
| `src/lib/api.ts` | Generic 500 body `{error:"Something went wrong", id}` with the detail logged; `authed(handler, {permission})` option |
| `src/lib/auth.ts` | Session rows (revocable), role in `currentUser` |
| `src/lib/config.ts` | Read flags; keep `PLANS` as-is (moved to DB in Phase 8) |
| `src/lib/llm.ts` | Delegate to the LLM provider; record real `usage` into `cost_ledger` |
| `src/lib/outreach/index.ts` | `deliver` → EmailProvider; refuse to send when the kill switch is off or `lead.demo=1`; set `approved_by`; record cost/attempt |
| `src/lib/outreach/find.ts` | Use PlacesProvider; record request count to `cost_ledger` |
| `src/app/api/auth/login/route.ts` | Rate limit |
| `src/app/api/auth/setup/route.ts` | First user gets role `owner` |
| `src/app/api/leads/approve/route.ts`, `src/app/api/leads/messages/[id]/route.ts`, `src/app/api/leads/[id]/route.ts` | Permission check (`operator`+), pass `user.id` to approval/send |
| `src/app/api/discovery/route.ts`, `[id]/route.ts`, `src/app/api/research/route.ts`, `src/app/api/media/*` | zod validation + permission checks |
| `src/app/api/outreach/inbound/route.ts`, `src/app/api/join/[token]/route.ts`, `public/lead/[token]/*` | Rate limit; `join` writes a `consents` row |
| `README.md` | Testing, flags and kill-switch sections |

**Not touched in Phase 1:** any `page.tsx` layout or styling, `components/*`, `src/demo/*`, the GitHub Pages workflow.

### Phase 1 acceptance

- `npm run lint`, `npm run typecheck` and `npm test` pass in CI.
- With default env, no external send or paid call is possible, and a test proves it.
- A `viewer` cannot approve or send, and a test proves it.
- Every send, approval, login and settings change writes an audit row.
- The app looks and works the same in the browser, checked manually against the current screens.

## Decisions needed from the product owner

1. Approve Phase 1 scope as listed.
2. Phase 2 choices: **Drizzle vs Kysely**, **BullMQ + Redis vs pg-boss**, and the hosting provider (Render blueprint exists).
3. Default model stays `claude-opus-5-5`. Should cheaper models be allowed for specific low-risk tasks, such as inbound intent classification? Yes or no.
4. Wording of the WhatsApp opt-in checkbox and the consent text (legal review recommended).
5. Fix the "MarketMitra" wording on `/u/[token]` (copy-only).
