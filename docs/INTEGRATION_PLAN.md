# Integration Plan

Every external service sits behind an adapter interface in `src/lib/providers/<kind>/`. Each adapter has a `mock` implementation, which is the default, and one or more real implementations. A real adapter is used only when both of these hold:

1. The required secret is set in the server environment.
2. The feature flag for that integration is on (`PROVIDER_<KIND>=real`).

The active mode of each provider is shown in a settings/status panel (a later, approved UI addition) and in `GET /api/system/status`.

> **Pricing:** only Anthropic prices were checked during this audit, against the current Claude API reference. Every other price below is marked **"verify"**: confirm it on the vendor's pricing page at decision time. No paid provider is enabled by this plan.

## 1. Adapter interfaces (Phase 1 skeleton)

```ts
interface LlmProvider     { structured<T>(…): Promise<T>; stream(…): AsyncIterable<Event>; }
interface PlacesProvider  { textSearch(q, page?): Promise<PlaceResult[]>; }
interface WebReader       { read(url): Promise<Page>; }            // existing lib/web.ts
interface EmailProvider   { send(msg): Promise<{ id: string }>; verifyWebhook(req): Promise<InboundEvent[]>; }
interface WhatsAppProvider{ sendTemplate(to, name, lang, vars): Promise<{ id }>; sendText(to, body): Promise<{ id }>; verifyWebhook(req): Promise<WaEvent[]>; }
interface VoiceProvider   { transcribeStream(…); synthesize(text, voice): Promise<Audio>; }
interface StorageProvider { put(key, body, type): Promise<void>; url(key): string; delete(key): Promise<void>; }
interface PaymentProvider { createCheckout(plan, workspace): Promise<{ url }>; verifyWebhook(req): Promise<PayEvent[]>; }
```

Every adapter call records a `cost_ledger` row. The row is marked `estimated` when the provider returns no usage figures.

## 2. Providers

| Kind | Mock (default) | Real option(s) | Status today | Pricing |
|---|---|---|---|---|
| LLM | Rules/templates (exists) | **Anthropic Claude**: `claude-opus-5-5` default | Integrated (`lib/llm.ts`) | Opus 5.5: $4 / $20 per M in/out tokens, cache reads $0.20/M. Sonnet 5.5: $2 / $10. Haiku 5.5: $0.10 / $0.50 (verified from the current Claude API reference) |
| Places | `demoBusinesses()` (exists) | Google Places API (New) Text Search | Integrated | Per-request SKU pricing with monthly free usage; **verify** |
| Web reading | Fixture pages | Built-in fetch (exists). Optional: Browser Use SDK for JS-heavy public pages | Integrated (fetch) | Browser Use cloud: **verify** |
| Email | Record-only (exists) | Resend (exists); alternatives SES, Postmark | Integrated | Free tier + monthly plans; **verify** |
| Inbound email | Paste-a-reply in UI (exists) | Resend inbound / SendGrid Inbound Parse / Mailgun routes → signed webhook | Integrated (query secret) | Included or low cost; **verify** |
| WhatsApp | Mock outbox | Meta WhatsApp Cloud API (direct) — preferred; or a BSP (e.g. Gupshup, Twilio) | Not integrated | Meta charges per message/conversation by category and country (marketing vs utility vs service); **verify** India rates |
| Voice STT | Browser SpeechRecognition (exists) | Deepgram streaming STT | Browser only | Per audio minute; **verify** |
| Voice TTS | Browser speechSynthesis (exists) | ElevenLabs, Deepgram Aura | Browser only | Per character/minute plans; **verify** |
| Voice agent | — | ElevenLabs Agents / Deepgram Voice Agent API | Not integrated | Per minute; **verify** |
| Storage | Local disk (exists) | Cloudflare R2 / AWS S3 | Local only | Per GB-month + operations; **verify** |
| Queue | In-process (exists) | Redis + BullMQ (managed Redis, e.g. Upstash/Render) **or** pg-boss on Postgres | In-process | Managed Redis small plans; **verify** |
| Database | SQLite (exists) | Managed Postgres (Render, Neon, Supabase, RDS) | SQLite | Small plans; **verify** |
| Hosting | GitHub Pages (preview) | Render (blueprint exists) / Railway / Fly | Preview only | Starter web + worker instances; **verify** |
| Payments | None | Razorpay (India) / Stripe — hosted checkout only | None | % per transaction; **verify** |
| Error tracking | console | Sentry (optional) | None | Free tier; **verify** |

## 3. WhatsApp: required setup (product-owner actions)

1. Create a Meta Business account and complete business verification.
2. Create a WhatsApp Business Account and register a phone number. The number cannot be in active use on the WhatsApp consumer app.
3. Create a system-user **permanent access token**. Store it only in the server secret store.
4. Submit message templates. A first-contact template needs approval in the MARKETING or UTILITY category.
5. Configure the webhook URL and a verify token. The app verifies `X-Hub-Signature-256` with the app secret.
6. Opt-in: a recipient must have opted in before business-initiated messages. The `/join` form gets an explicit, separate WhatsApp opt-in checkbox, which needs approval.
7. Free-form replies are allowed only inside the 24-hour customer-service window that opens after the user messages us.

The app will **never** use WhatsApp Web automation or unofficial libraries.

## 4. Email: hardening

- Verify the sending domain with SPF, DKIM and DMARC.
- Add `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers.
- Move inbound to signed webhooks, and keep the query secret only as a fallback during the migration.
- Track bounces and complaints, and auto-suppress on hard bounce or complaint.
- Keep the daily limit (`OUTREACH_DAILY_LIMIT`) and add a warm-up schedule for new domains.

## 5. Approval gates (cannot be bypassed by the agent)

| Action | Gate |
|---|---|
| First message to any contact, any channel | Human approval per message (bulk approve allowed, logged per message) |
| Follow-up within an approved sequence | Allowed if the sequence was approved and the contact has not replied or opted out |
| Reply to an inbound message | Draft + approval (auto-send can be enabled later per workspace, explicitly) |
| Discovery job above N Places requests | Approval with a cost estimate |
| Any new paid provider | Product-owner approval + env flag |
| Production payments | Product-owner approval |

## 6. Resources

The product owner supplied these entry points: Claude tool use, the Anthropic TypeScript SDK, streaming and the tool runner; the Browser Use SDK; ElevenLabs Agents; the Deepgram Voice Agent; the WhatsApp Business Platform; Google Places policies; and TRAI. The links are listed in PROJECT_AUDIT.md §8.
