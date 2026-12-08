# Existing UI Inventory

Every screen in the current app, as it exists at commit `d113c0b`. **Nothing here is to be redesigned.** "Proposed implementation" describes backend work behind the existing UI. Visual changes are limited to small additions such as an approval badge or a "preview" label, and each one needs approval.

Legend:
- **Real**: calls a real server route that reads or writes the database or a provider.
- **Demo fallback**: the server returns generated data because a provider key is missing; the data is labelled `demo`.
- **Preview**: the GitHub Pages build, where data comes from `src/demo/fixtures.json`.

Shared design system (keep):
- Plus Jakarta Sans font and a 10px radius on every surface.
- From `components/ui.tsx`: `SURFACE`, `Card`, buttons and fields.
- From `components/kpi.tsx`: `GRADIENTS` (green, blue, violet, rose, amber), `StatCard`/`StatRow`, `KpiShell`/`KpiCard`.
- Robot-head assistant avatar.

---

## 1. Team shell (sidebar layout)

| Field | Detail |
|---|---|
| Route | Wraps `/overview`, `/home`, `/discovery`, `/leads`, `/demos` — `src/app/(team)/layout.tsx` |
| Components | Sidebar nav, pipeline section (live counts), `AskVibly` card, user footer + sign out, mobile menu, `AssistantDock` (`components/assistant.tsx`) |
| Existing functionality | Auth guard via `/api/auth/me`; nav; sign out (`/api/auth/logout`); pipeline counts; dock open/close persisted in sessionStorage |
| Mock functionality | None in the full app. In preview, the user is "Demo User" |
| Missing backend | Role/permission info for showing/hiding actions; unread-reply notifications; workspace switcher (multi-tenant) |
| Data required | Current user (name, email, role), pipeline counts, unread counts, pending approvals count |
| Endpoint needed | `GET /api/auth/me` (extend with role, workspace); `GET /api/notifications/summary` (new) |
| Proposed implementation | Add `role` and `workspaceId` to the session; add a pending-approvals count badge to the existing pipeline list (small, approval needed) |

## 2. Login / first-run setup

| Field | Detail |
|---|---|
| Route | `/login` — `src/app/login/page.tsx` |
| Components | Email/password form; switches to "create admin" when no users exist |
| Existing functionality | Real: `POST /api/auth/setup` (only when the users table is empty), `POST /api/auth/login` |
| Mock functionality | None (preview: login is skipped) |
| Missing backend | Rate limiting / lockout; password reset; invite teammates; 2FA (optional) |
| Data required | Credentials |
| Endpoint needed | Existing + `POST /api/auth/invite`, `POST /api/auth/reset` (later) |
| Proposed implementation | Add an IP+email rate limiter (Phase 1). Add invites and roles (Phase 1). Password reset by email (Phase 2) |

## 3. Overview ("All Client Data")

| Field | Detail |
|---|---|
| Route | `/overview` — `src/app/(team)/overview/page.tsx` |
| Components | Gradient hero, `StatRow`/`StatCard` KPIs, `KpiCard`s (Outreach Activity, Reply Rate, Research Coverage, Usage Rate, No Public Email), breakdown rows (Sent, Received, AI replies, Auto replies, Emails found, Lost), "Open the full assistant" |
| Existing functionality | Real: `GET /api/overview` aggregates leads, messages, jobs and research from the DB |
| Mock functionality | Values are real counts, but they include demo-flagged leads when demo mode was used |
| Missing backend | Date-range filter; campaign split; channel split (email/WhatsApp/voice); spend (AI + provider costs); exclude demo data |
| Data required | Counts by status/channel/date, costs, reply rates |
| Endpoint needed | `GET /api/overview?from&to&campaign` (extend); `GET /api/costs/summary` (new) |
| Proposed implementation | Keep the cards. Make the route exclude `demo=1` by default, and add range params. Add a cost card only after the cost ledger exists |

## 4. Assistant (Home)

| Field | Detail |
|---|---|
| Route | `/home` — `src/app/(team)/home/page.tsx`; also the floating `AssistantDock` on other pages |
| Components | Robot avatar, greeting and briefing cards, chat thread, suggestion chips, mic button and mute (`useVoice`) |
| Existing functionality | Real: `GET /api/assistant/briefing`, `POST /api/assistant/chat` → `lib/assistant.ts` `command()` (rule-based intents; optional LLM intent parse); can start discovery and research, draft, pause and resume jobs, and send approved items |
| Mock functionality | Voice is the browser Web Speech API (recognition and synthesis), so quality and language depend on the browser. In preview, answers are pre-recorded per intent |
| Missing backend | A true agent: multi-step planning, tool calls with permission checks, an approval queue, streaming responses, conversation persistence, memory, cost tracking |
| Data required | Conversation history, tool results, approvals, user role |
| Endpoint needed | `POST /api/agent/runs` (start, streamed with SSE); `GET /api/agent/runs/:id`; `POST /api/approvals/:id/decide`; `GET /api/agent/conversations` |
| Proposed implementation | Keep this exact UI. Replace `command()` with the agent runtime (Claude Messages API, manual tool loop). Stream text into the existing bubbles. Tool calls that need approval render as an approval card in the thread (new small component, approval needed). Server voice later (Phase 6) |

## 5. Discovery

| Field | Detail |
|---|---|
| Route | `/discovery` — `src/app/(team)/discovery/page.tsx` |
| Components | Job form (name, areas, categories, per-category, min rating, min/max reviews, website/social filters); job list with progress, pause/resume/cancel; stat cards (Businesses found, Added to Vendors, Skipped or filtered); "Add GOOGLE_PLACES_API_KEY…" banner |
| Existing functionality | Real: `GET/POST /api/discovery`, `GET/POST /api/discovery/:id` (start, pause, resume, cancel); background loop `kickDiscovery` |
| Mock functionality | Without a Places key, `demoBusinesses()` generates sample businesses (flagged demo) |
| Missing backend | Durable queue; per-job cost estimate before start; daily API budget; additional licensed data sources; dedupe across sources |
| Data required | Job params, progress units, cost estimate |
| Endpoint needed | Existing + `POST /api/discovery/estimate` (new) |
| Proposed implementation | Move units to queue jobs (Phase 1). Show "estimated Places requests" before start (Phase 2). Keep Google Places as the primary source within its policies |

## 6. Vendors (Leads)

| Field | Detail |
|---|---|
| Route | `/leads` — `src/app/(team)/leads/page.tsx` (558 lines, largest screen) |
| Components | Status tabs, search, list with coloured avatars and score dots, select-all/bulk actions, detail panel (tinted header with Fit, Google rating, Opportunity), contact editor, research report (Facts, Gaps, Marketing presence, Recommended services, Sources), draft card (edit, approve, delete), message history, "paste their reply" |
| Existing functionality | Real: `GET /api/leads`, `GET/PATCH/POST /api/leads/:id` (log reply, send manual reply), `POST /api/research`, `POST /api/leads/draft`, `POST /api/leads/approve`, `PATCH/POST/DELETE /api/leads/messages/:id`, `POST /api/leads/search` |
| Mock functionality | Rules report and template drafts when no Claude key; sends recorded but not delivered when no Resend key |
| Missing backend | WhatsApp channel; consent/lawful-basis record per contact; per-channel suppression; approval audit (who approved); reply notifications; scheduling; campaign assignment |
| Data required | Lead, contacts with source and consent, research, messages per channel, approvals |
| Endpoint needed | Existing + `GET/POST /api/leads/:id/consent`, `POST /api/messages` (channel-agnostic), `GET /api/approvals?lead=` |
| Proposed implementation | Keep the screen. Route sends through the new channel adapters plus the approval queue. Record `approved_by`. Add a WhatsApp option only after the Meta Cloud API setup is approved |

## 7. Demo videos (Media library)

| Field | Detail |
|---|---|
| Route | `/demos` — `src/app/(team)/demos/page.tsx` |
| Components | Stat cards (Videos, Images, Business types covered, Storage), upload form (title, "Show to" industry), grid with industry dot and delete |
| Existing functionality | Real: `GET/POST /api/media`, `PATCH/DELETE /api/media/:id`; files stored on local disk |
| Mock functionality | Public folder videos are seeded via `npm run seed:demos` |
| Missing backend | Object storage (S3/R2); virus/type sniffing; CDN; generated content (posters/videos) saved as assets |
| Data required | Media metadata and storage keys |
| Endpoint needed | Existing; storage adapter underneath |
| Proposed implementation | Introduce a `StorageAdapter` (local disk default; R2/S3 when approved) without changing the screen |

## 8. Public sample page

| Field | Detail |
|---|---|
| Route | `/s/[token]` — `src/app/s/[token]/page.tsx` |
| Components | Business-branded hero, `PosterCanvas` previews (`components/poster/engine.tsx`) using industry palettes, up to 3 demo media, CTA to `/join/[token]` |
| Existing functionality | Real: `GET /api/public/lead/:token` |
| Mock functionality | Poster content uses `SAMPLE_DATA` templates; this is a sample by design and must stay labelled as such |
| Missing backend | View tracking (opened/clicked), token expiry, rate limiting |
| Data required | Public-safe lead fields only |
| Endpoint needed | Existing + `POST /api/public/lead/:token/event` |
| Proposed implementation | Add token expiry and an event log (Phase 2) |

## 9. Public "send your details" form

| Field | Detail |
|---|---|
| Route | `/join/[token]` — `src/app/join/[token]/page.tsx` |
| Components | Owner/business fields, phone/WhatsApp/email, consent checkbox, thank-you state |
| Existing functionality | Real: `POST /api/join/:token` validates input, requires consent, saves `vendor_details` and writes an audit log row |
| Mock functionality | None (preview stores in localStorage) |
| Missing backend | Consent record with timestamp, text version and IP; WhatsApp opt-in capture (needed for Meta business-initiated messages); bot protection; rate limiting |
| Data required | Form fields, consent text version |
| Endpoint needed | Existing (extend) |
| Proposed implementation | Store the consent record in the new `consents` table. Add a separate, explicit, optional WhatsApp opt-in checkbox (approval needed) |

## 10. Public unsubscribe

| Field | Detail |
|---|---|
| Route | `/u/[token]` — `src/app/u/[token]/page.tsx` |
| Components | Confirm and done states |
| Existing functionality | Real: `POST /api/public/lead/:token/unsubscribe` adds the email to `outreach_suppressions` |
| Mock functionality | None |
| Missing backend | Suppression per channel and per phone number; one-click `List-Unsubscribe-Post` header handling |
| Data required | Token → contact |
| Endpoint needed | Existing (extend) |
| Proposed implementation | Generalise to `suppressions(channel, address)`. Note: the copy still says "Stop emails from **MarketMitra**?". This is a branding leftover to fix with approval (copy-only change) |

## 11. Root

| Field | Detail |
|---|---|
| Route | `/` — `src/app/page.tsx` redirects to `/overview` (the static build uses a client redirect) |

---

## Components inventory

| Component | File | Used by |
|---|---|---|
| `SURFACE`, `Card`, `Button`, `Field`, `Empty`, … | `components/ui.tsx` | all team pages |
| `GRADIENTS`, `KpiShell`, `KpiCard`, `StatCard`, `StatRow` | `components/kpi.tsx` | overview, discovery, leads, demos, home |
| `AssistantDock`, `useVoice`, `dockStore`, `mutedStore` | `components/assistant.tsx` | team layout, home |
| `PosterCanvas`, `SAMPLE_DATA`, formats, export (`html-to-image`) | `components/poster/*` | `/s/[token]` |
| `DemoBoot` (no-op in the real app; fetch interceptor in the preview) | `demo/boot.tsx` | root layout |

No page or component is proposed for removal.
