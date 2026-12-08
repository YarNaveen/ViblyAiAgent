# Database Design

## 1. Current (SQLite, `src/lib/db.ts`)

| Table | Purpose | Notes |
|---|---|---|
| `users` | id, name, email, password_hash, created_at | No role, no workspace |
| `leads` | Business record + pipeline status, contact fields, pitch JSON, `token` (unique, public link), `demo` flag, discovery fields (`job_id`, `source`, `source_ref`, `country/state/city`, `description`, `research_status`, `discovered_at`) | One row per business; contacts are columns, not rows |
| `lead_messages` | Drafts, sent and received messages per lead (channel, status, subject, body, timestamps) | No `approved_by` |
| `outreach_suppressions` | `email` PK | Email only |
| `vendor_details` | Submitted via `/join` | Consent stored as a boolean |
| `demo_media` | Uploaded media metadata | Files on local disk |
| `audit_logs` | actor, action, user_id, lead_id, meta JSON, created_at | Mutable |
| `discovery_jobs` | Params, progress, state | |
| `research_reports` | Report JSON + sources per lead | |

Migrations are an `ADDED_COLUMNS` list that runs `ALTER TABLE` when a column is missing. There are no down migrations and no version table.

## 2. Target: PostgreSQL on Supabase (Free plan — see ZERO_COST_PLAN.md)

**Decision for Phase 1:** choose between **Drizzle ORM** and **Kysely** (both typed, SQL-first, with migration files). Prisma is heavier for this codebase. Either way, migrations are versioned files in `db/migrations/`.

Every business table carries `workspace_id`, which makes the app multi-tenant-ready even while only one workspace exists. `created_at`/`updated_at` are `timestamptz`. IDs are UUIDv7 or ULID text, keeping the current `uid()` style.

### Core

| Table | Key columns |
|---|---|
| `workspaces` | id, name, plan_id, settings JSONB, created_at |
| `users` | id, email (unique), name, password_hash, created_at, disabled_at |
| `memberships` | workspace_id, user_id, role (`owner`,`admin`,`operator`,`viewer`) |
| `sessions` | id, user_id, created_at, expires_at, revoked_at, ip, user_agent (enables server-side logout) |
| `api_credentials` | workspace_id, provider, encrypted_secret, last4, created_by — **only if** per-workspace keys are needed; otherwise env secrets |

### Businesses & contacts

| Table | Key columns |
|---|---|
| `businesses` (from `leads`) | id, workspace_id, name, category, industry, address, city, state, country, website, rating, review_count, source, source_ref, demo, status, score, pitch JSONB, public_token, token_expires_at |
| `contact_points` | id, business_id, channel (`email`,`phone`,`whatsapp`,`instagram`,…), value, source_url, found_at, verified_at |
| `consents` | id, contact_point_id, channel, basis (`opt_in`,`legitimate_interest`,`existing_customer`), text_version, captured_via, ip, captured_at, withdrawn_at |
| `suppressions` | workspace_id, channel, address (unique together), reason, created_at |
| `vendor_details` | as today + consent_id |

### Work

| Table | Key columns |
|---|---|
| `discovery_jobs`, `discovery_units` | job params; unit = (area, category, page) with state, attempts, last_error |
| `research_reports` | business_id, model, report JSONB, sources JSONB, cost_id |
| `campaigns` | id, workspace_id, name, channel, audience filter, status, schedule |
| `messages` (from `lead_messages`) | id, business_id, campaign_id, channel, direction, status (`draft`,`awaiting_approval`,`queued`,`sent`,`delivered`,`read`,`failed`,`received`), subject, body, template_name, provider_message_id, error, approved_by, approved_at, sent_at |
| `message_events` | message_id, type (provider webhook events), payload, at |
| `approvals` | id, workspace_id, kind, subject_type, subject_id, payload JSONB, requested_by (user/agent run), status, decided_by, decided_at, note |
| `jobs` (only if using pg-boss/Postgres queue) | managed by the queue library |

### Agent

| Table | Key columns |
|---|---|
| `agent_conversations` | id, workspace_id, user_id, title, created_at |
| `agent_runs` | id, conversation_id, status (`running`,`waiting_approval`,`done`,`failed`,`cancelled`), model, error |
| `agent_messages` | run_id, role, content JSONB (full content blocks incl. tool_use/tool_result), created_at |
| `tool_calls` | run_id, tool, input JSONB, policy, status, approval_id, output JSONB, duration_ms |
| `memories` | workspace_id, key, value, source, created_by, created_at (no secrets — enforced by validation) |

### Money & observability

| Table | Key columns |
|---|---|
| `cost_ledger` | workspace_id, provider, unit (tokens/requests/messages/seconds), quantity, unit_cost, currency, estimated BOOLEAN, ref_type, ref_id, at |
| `budgets` | workspace_id, provider, period, limit_amount, action_on_exceed (`block`,`ask`) |
| `plans` | id, name, price, currency, period, features JSONB (moves `PLANS` out of code) |
| `audit_logs` | id, workspace_id, actor_type, actor_id, action, subject_type, subject_id, meta JSONB, ip, at — **append-only** (no UPDATE/DELETE grant to the app role) |
| `media_assets` (from `demo_media`) | + storage_key, storage_provider, checksum |

## 3. Migration path from SQLite

1. Add the DB layer and write the Postgres schema as migration `0001`.
2. Write a one-off script `scripts/migrate-sqlite-to-postgres.mjs`. It maps:
   - `leads` → `businesses` + `contact_points`
   - `lead_messages` → `messages`
   - `outreach_suppressions` → `suppressions(channel='email')`
   - `vendor_details.consent` → a `consents` row with basis `opt_in` and `text_version='legacy'`
3. The script runs dry first and prints counts.
4. Keep the existing helper signatures (`all/get/run/insert/update`) as a thin compatibility layer during the switch, so the domain modules change gradually.
5. Keep SQLite for local zero-setup dev until Postgres is proven. Feature parity is checked by the test suite (TESTING_PLAN.md).

## 4. Retention

| Data | Default retention (proposal, needs approval) |
|---|---|
| Google Places content | Per Places policy: store `place_id` indefinitely. Refresh other fields rather than keep them long-term; verify the current policy text |
| Messages | 24 months |
| Audit logs | 24 months (immutable) |
| Agent transcripts | 12 months |
| Suppressions | Indefinite (needed to honour opt-out) |
