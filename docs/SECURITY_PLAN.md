# Security, Legal & Compliance Plan

This is an engineering plan, not legal advice. Items marked **⚖** need review by a qualified lawyer before real outreach starts.

## 1. Current security posture (observed)

| Area | Status |
|---|---|
| Passwords | scrypt hashes ✅ |
| Session | HMAC-signed cookie, HttpOnly, SameSite=Lax, Secure in production ✅. Stateless, so it cannot be revoked server-side ⚠ |
| Login | **No rate limiting / lockout** ❌ |
| Authorisation | Any signed-in user can do everything ❌ |
| CSRF | Relies on SameSite=Lax + JSON bodies; acceptable for now, but no explicit token ⚠ |
| Errors | `fail()` in `lib/api.ts` returns `e.message` for 500s, which can leak internals ❌ |
| SSRF | `lib/web.ts` `safeUrl` blocks private hosts ✅ (re-verify DNS-rebinding handling in Phase 1) |
| Webhook | Inbound email secret in query string (`?secret=`); not signed ⚠ |
| Public tokens | Unique per lead, never expire ⚠ |
| Uploads | Type whitelist + 200 MB limit ✅; MIME is trusted from the client ⚠ |
| Secrets | Read from env server-side only ✅; the Pages preview contains none ✅ |
| Audit | `audit_logs` exists ✅; mutable ⚠ |
| Dependencies | No automated audit (Dependabot/npm audit in CI) ⚠ |

## 2. Controls to add

| Control | Phase |
|---|---|
| RBAC roles: `owner`, `admin`, `operator`, `viewer`. Checked in route wrappers **and** in the tool registry | 1 |
| Rate limits: login (per IP + email), public forms, webhooks, agent runs | 1 |
| Generic 500 responses with an error id; details only in server logs | 1 |
| zod validation on every route body and every tool input | 1 |
| Server-side sessions table (revocation, "sign out everywhere") | 1 |
| Approval queue: first contact on any channel, any spend above budget, any bulk action | 1 |
| Append-only audit log (DB grants) for auth, approvals, sends, tool calls, settings changes, exports | 1 |
| Webhook signature verification: Meta `X-Hub-Signature-256`, email provider signing (e.g. Svix for Resend) | 2–4 |
| Public token expiry + rotation | 2 |
| Secrets in the host secret manager; per-workspace keys (if ever) encrypted with an env master key; never shown back in full | 1 |
| Upload content sniffing (magic bytes) | 2 |
| CSP and security headers via `next.config.ts` headers | 2 |
| Dependabot + `npm audit` in CI | 1 |
| Backups: daily Postgres backups with a restore test | 1 (when Postgres lands) |
| Kill switch: env `OUTREACH_SENDING_ENABLED=false` (default) stops all external sends, regardless of approvals | 1 |

## 3. AI-specific risks

| Risk | Control |
|---|---|
| Prompt injection from websites and inbound messages | Treat as data in delimited blocks. Never let it change tool permissions. Side-effecting tools always need human approval. Allow-list of tools per role |
| Hallucinated facts or contacts | Research already enforces sources. Contacts must have a `source_url`. Drafts may only reference stored facts. The model never writes contact fields |
| Unbounded spend | Per-run `max_tokens`, max tool iterations, per-workspace daily budget in `budgets`, cost ledger per call |
| Secret leakage via the model | Secrets never enter prompts or memory. Memory writes are validated against key patterns |
| Over-claiming success | A tool result reflects the provider response. The UI shows "sent" only after the provider accepts, and "delivered" only after the webhook confirms |

## 4. Legal & compliance

| Topic | Requirement / plan |
|---|---|
| **India DPDP Act 2023** ⚖ | Personal data of business owners (names, personal phones/emails) is in scope. Need: purpose limitation, a notice, a consent or legitimate-use basis, data-principal rights (access, correction, erasure), breach handling. Rules under the Act are being notified in stages; confirm the current status |
| **TRAI TCCCPR 2018 / commercial communications** ⚖ | Promotional SMS and calls in India require sender registration on DLT, template registration, and DND/preference scrubbing. **No SMS or outbound calls in the early phases.** WhatsApp is governed by Meta's policies plus Indian law |
| **WhatsApp Business Policy** | Official Cloud API only; opt-in required before business-initiated messages; approved templates; honour opt-outs; quality rating can restrict sending |
| **Email (CAN-SPAM, India IT Act, GDPR if EU recipients)** | Accurate sender identity, physical address, working unsubscribe (exists), honour within days, no deceptive subjects. B2B cold email to role addresses is lower risk than to personal addresses; still record a basis |
| **Google Places Terms** | No scraping of Google Maps. Show attribution where Places data is displayed. Respect caching/retention limits. Places data may not be used to build a competing database; verify current terms |
| **Website crawling** | robots.txt (exists), rate-limit, identify the user agent, no bypass of logins or CAPTCHAs |
| **Voice** | No cloning of real people or copyrighted characters without a licence. Disclose that the assistant is AI where required |
| **Payments** | Out of scope until approved; use a PCI-compliant provider's hosted checkout (e.g. Razorpay/Stripe). Never handle card data |
| **Brand** | `/u/[token]` still says "MarketMitra"; align branding to avoid misleading recipients |

## 5. Defaults that protect the user

- All providers run in `mock` mode unless a key is present **and** the feature flag is turned on.
- `OUTREACH_SENDING_ENABLED` defaults to `false`.
- First-contact messages always require approval, and this cannot be disabled through the agent.
- Demo-flagged records can never be sent to.
- No paid API call happens without either an explicit user action or a configured budget.
