"use client";
import { useState } from "react";
import { Activity, AlertTriangle, Bot, Check, Copy, KeyRound, ListChecks, Mail, MessageCircle, RefreshCw, Send, Settings as SettingsIcon, Square, Trash2, Users, X } from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { Button, Input, PageHeader, SURFACE, Select, cx, useToast } from "@/components/ui";

type AiStatus = {
  state: "ready" | "not_configured" | "no_budget" | "budget_used"; message: string; provider: string; providerLabel: string; model: string; configured: boolean;
  free: boolean; fallbacks: { id: string; label: string; model: string }[]; requestsToday: number; dailyCap: number;
  budgetUsd: number; spentUsd: number; prices: { model: string; inputPerMillion: number; outputPerMillion: number };
  estimates: { action: string; usd: number }[]; note: string;
};
type Settings = { sendingEnabled: boolean; autoReply: boolean; emailConfigured: boolean; testMode: boolean; testEmail: string; testPhone: string };
type System = { database: string; discovery: string; ai: string; email: string; whatsapp: string; replies: string; storage: string; costs: { totalUsd: number; rows: { provider: string; unit: string; q: number; usd: number; calls: number }[] } };
type Run = { id: string; title: string; status: string; steps: number; progress: string; error: string | null; updated_at: string };
type Me = { permissions: string[]; user: { id: string; email: string; name: string; role: string } | null };
type Member = { id: string; email: string; name: string; role: string; created_at: string; status?: string };
type Health = { key: string; label: string; state: "ok" | "warn" | "off" | "error"; detail: string; checkedAt: string };
const SETUP: Record<string, string[]> = {
  gemini: ["Create a free API key in Google AI Studio (aistudio.google.com/apikey).", "Add GEMINI_API_KEY=… to .env.local on the server and restart the app.", "Optional: add GROQ_API_KEY=… (console.groq.com/keys) as the automatic fallback and for voice."],
  groq: ["Create a free API key at console.groq.com/keys.", "Add GROQ_API_KEY=… to .env.local on the server and restart the app."],
  anthropic: ["Create an API key in the Anthropic Console (console.anthropic.com). API use is paid with prepaid credits.", "Add ANTHROPIC_API_KEY=… to .env.local and restart the app.", "Set a monthly budget below. Nothing is spent while it is $0."],
};

const usd = (n: number) => `$${n < 0.01 && n > 0 ? n.toFixed(4) : n.toFixed(2)}`;

/** Owner controls: AI provider and budget, the sending switch, connected services, agent tasks. */
export default function SettingsPage() {
  const toast = useToast();
  const ai = useApi<AiStatus>("/api/ai/status");
  const st = useApi<Settings>("/api/settings");
  const sys = useApi<System>("/api/system/status");
  const runs = useApi<{ runs: Run[] }>("/api/agent/runs");
  const me = useApi<Me>("/api/auth/me");
  const [refresh, setRefresh] = useState(0);
  const health = useApi<{ checks: Health[] }>(`/api/system/health${refresh ? `?refresh=1&n=${refresh}` : ""}`);
  const owner = Boolean(me.data?.permissions.includes("settings"));
  const [budget, setBudget] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const save = async (key: string, body: Record<string, unknown>, done: string) => {
    setBusy(key);
    try {
      await api("/api/settings", { body });
      toast(done, "ok");
      await Promise.all([ai.reload(), st.reload(), sys.reload()]);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save", "error");
    } finally {
      setBusy(null);
    }
  };
  const cancel = async (id: string) => {
    try { await api(`/api/agent/runs/${id}`, { body: { action: "cancel" } }); toast("Task stopped", "ok"); } catch (e) { toast(e instanceof Error ? e.message : "Couldn't stop it", "error"); }
    void runs.reload();
  };

  const a = ai.data;
  return (
    <div className="flex flex-col gap-4 pb-8">
      <PageHeader title="Settings" subtitle="AI, sending and connected services. Paid services stay off until you turn them on here." icon={<SettingsIcon className="size-5" />} />

      {/* AI */}
      <section className={cx(SURFACE, "p-5")}>
        <div className="flex items-start gap-3">
          <div className="grid size-9 place-items-center rounded-[10px] bg-violet-50 text-violet-700"><Bot className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">AI agent
              {a && <span className={cx("rounded-[10px] px-2 py-0.5 text-[11px] font-medium", a.state === "ready" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>{a.state === "ready" ? "On" : a.state === "not_configured" ? "Not connected" : a.state === "no_budget" ? "Off (budget $0)" : "Paused (budget used)"}</span>}
            </p>
            <p className="mt-1 text-[13px] text-muted">{a?.message || "Checking…"}</p>
          </div>
        </div>

        {a && (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-[10px] border border-line/70 bg-slate-50/70 p-4 text-[13px]">
              <p className="font-medium">Provider</p>
              <p className="mt-1 text-muted">{a.providerLabel} · model {a.model}{a.free ? " · free tier" : ""}</p>
              {a.fallbacks.length > 0 && <p className="mt-1 text-muted">Automatic fallback when it is rate-limited: {a.fallbacks.map((f) => `${f.label} (${f.model})`).join(", ")}</p>}
              {a.free && <p className="mt-1 text-muted">AI requests today: <span className="font-medium tabular-nums text-ink">{a.requestsToday}</span> of {a.dailyCap} (AI_DAILY_REQUEST_CAP)</p>}
              <p className="mt-1 text-muted">API key on the server: {a.configured ? <span className="font-medium text-emerald-700">present</span> : <span className="font-medium text-amber-800">missing</span>} (the key itself is never shown or sent to the browser)</p>
              {!a.configured && (
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-muted">
                  {(SETUP[a.provider] || SETUP.gemini).map((l) => <li key={l}>{l}</li>)}
                </ol>
              )}
              <div className="mt-4 flex flex-wrap items-end gap-2">
                <label className="block">
                  <span className="mb-1 block text-[12px] font-medium">Monthly AI budget (USD)</span>
                  <Input type="number" min={0} max={1000} step={1} className="w-32" disabled={!owner} value={budget ?? String(a.budgetUsd)} onChange={(e) => setBudget(e.target.value)} />
                </label>
                {owner && <Button size="sm" loading={busy === "budget"} onClick={() => void save("budget", { aiBudgetUsd: Number(budget ?? a.budgetUsd) || 0 }, "Budget saved")}>Save budget</Button>}
                <p className="w-full text-[12px] text-muted">{a.free ? "The free tier doesn't use this budget; it applies only to paid providers. " : ""}Spent this month: {usd(a.spentUsd)}. AI stops automatically when the budget is reached.{owner ? "" : " Only the owner can change this."}</p>
              </div>
            </div>
            <div className="rounded-[10px] border border-line/70 p-4 text-[13px]">
              <p className="font-medium">{a.free ? "Cost" : "Estimated cost before you turn it on"}</p>
              <p className="mt-1 text-[12px] text-muted">{a.free ? `${a.prices.model} on the free tier: $0 per call.` : `${a.prices.model}: $${a.prices.inputPerMillion} per million input tokens, $${a.prices.outputPerMillion} per million output tokens (list price).`}</p>
              <table className="mt-2 w-full text-[12.5px]">
                <tbody>
                  {a.estimates.map((e) => (
                    <tr key={e.action} className="border-t border-line/60"><td className="py-1.5 pr-2 text-muted">{e.action}</td><td className="py-1.5 text-right font-medium tabular-nums">≈ {usd(e.usd)}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11.5px] text-muted">{a.note}</p>
            </div>
          </div>
        )}
      </section>

      {/* Sending */}
      <section className={cx(SURFACE, "p-5")}>
        <div className="flex items-start gap-3">
          <div className="grid size-9 place-items-center rounded-[10px] bg-sky-50 text-sky-700"><Send className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">Sending</p>
            <p className="mt-1 text-[13px] text-muted">Master switch for everything that leaves the app (email, WhatsApp). While it is off, approved messages wait in the queue and nothing is sent.</p>
          </div>
        </div>
        {st.data && (
          <div className="mt-4 flex flex-col gap-3 text-[13px]">
            <Toggle label="Sending" on={st.data.sendingEnabled} disabled={!owner} busy={busy === "send"}
              note={st.data.sendingEnabled ? "On: approved messages go out within the daily limit." : st.data.emailConfigured ? "Off." : "Off. Email is not set up yet, so even when on, emails would be held."}
              onChange={(v) => void save("send", { sendingEnabled: v }, v ? "Sending switched on" : "Sending switched off")} />
            <Toggle label="Test mode" on={st.data.testMode} disabled={!owner} busy={busy === "test"}
              note={st.data.testMode ? `On: emails go to ${st.data.testEmail || "(no test email set)"} and WhatsApp opens ${st.data.testPhone ? "+" + st.data.testPhone : "(no test number)"}, not the business.` : "Off: emails and WhatsApp go to the real businesses."}
              onChange={(v) => void save("test", { testMode: v }, v ? "Test mode on: messages go to your test address" : "Test mode off: messages now go to the real businesses")} />
            <Toggle label="Send replies without review" on={st.data.autoReply} disabled={!owner} busy={busy === "auto"}
              note="Off: replies to businesses are drafted for a person to approve. Recommended: off." onChange={(v) => void save("auto", { autoReply: v }, "Saved")} />
          </div>
        )}
      </section>

      {/* Health */}
      <section className={cx(SURFACE, "p-5")}>
        <div className="flex items-start gap-3">
          <div className="grid size-9 place-items-center rounded-[10px] bg-emerald-50 text-emerald-700"><Activity className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">Service health</p>
            <p className="mt-1 text-[13px] text-muted">Live checks with free metadata calls: each proves the key works, not just that one is set.</p>
          </div>
          <Button size="sm" variant="secondary" icon={<RefreshCw className="size-3.5" />} loading={health.loading} onClick={() => setRefresh((n) => n + 1)}>Check now</Button>
        </div>
        <div className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
          {health.data?.checks.map((c) => (
            <div key={c.key} className="flex items-start gap-2 rounded-[10px] border border-line/70 px-3 py-2">
              {c.state === "ok" ? <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" /> : c.state === "error" ? <X className="mt-0.5 size-3.5 shrink-0 text-rose-600" /> : <AlertTriangle className={cx("mt-0.5 size-3.5 shrink-0", c.state === "off" ? "text-slate-400" : "text-amber-600")} />}
              <span><span className="font-medium">{c.label}:</span> <span className="text-muted">{c.detail}</span></span>
            </div>
          )) || <p className="text-muted">Checking…</p>}
        </div>
        {health.data?.checks[0] && <p className="mt-2 text-[11.5px] text-muted">Checked {timeAgo(health.data.checks[0].checkedAt)}.</p>}
      </section>

      {/* Services */}
      <section className={cx(SURFACE, "p-5")}>
        <p className="text-[15px] font-semibold">Connected services</p>
        {sys.data && (
          <div className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
            {([["Database", sys.data.database], ["Finding businesses", sys.data.discovery], ["AI", sys.data.ai], ["Email", sys.data.email], ["WhatsApp", sys.data.whatsapp], ["Replies", sys.data.replies], ["File storage", sys.data.storage]] as const).map(([k, v]) => {
              const off = /not set up|not configured|not connected|not working|sample|local disk|off|\$0/i.test(v);
              return (
                <div key={k} className="flex items-start gap-2 rounded-[10px] border border-line/70 px-3 py-2">
                  {off ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" /> : <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />}
                  <span><span className="font-medium">{k}:</span> <span className="text-muted">{v}</span></span>
                </div>
              );
            })}
          </div>
        )}
        {sys.data && <p className="mt-3 text-[12px] text-muted">Recorded spending this month: {usd(sys.data.costs.totalUsd)}{sys.data.costs.rows.length ? ` (${sys.data.costs.rows.map((r) => `${r.provider} ${usd(r.usd)}`).join(", ")})` : ""}.</p>}
      </section>

      <WhatsAppSection />
      <PasswordSection />
      {me.data?.permissions.includes("team") && <TeamSection meId={me.data.user?.id || ""} />}

      {/* Tasks */}
      <section className={cx(SURFACE, "p-5")}>
        <p className="flex items-center gap-2 text-[15px] font-semibold"><ListChecks className="size-4" />Your recent AI tasks</p>
        {runs.data && runs.data.runs.length === 0 && <p className="mt-2 text-[13px] text-muted">No AI tasks yet. Tasks appear here when the AI agent is on and you ask it to do something.</p>}
        <div className="mt-2 divide-y divide-line/60">
          {runs.data?.runs.map((r) => (
            <div key={r.id} className="flex items-center gap-3 py-2 text-[13px]">
              <span className={cx("rounded-[10px] px-2 py-0.5 text-[11px] font-medium", r.status === "done" ? "bg-emerald-50 text-emerald-700" : r.status === "running" ? "bg-sky-50 text-sky-700" : r.status === "waiting_approval" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-muted")}>{r.status.replace("_", " ")}</span>
              <span className="min-w-0 flex-1 truncate" title={r.progress || r.error || ""}>{r.title}</span>
              <span className="text-[12px] text-muted">{r.steps} step{r.steps === 1 ? "" : "s"} · {timeAgo(r.updated_at)}</span>
              {["running", "waiting_approval"].includes(r.status) && <Button size="sm" variant="ghost" icon={<Square className="size-3" />} onClick={() => void cancel(r.id)}>Stop</Button>}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-muted">To continue a stopped or failed task, open the assistant and say &quot;continue&quot;.</p>
      </section>
    </div>
  );
}

function Toggle({ label, on, note, onChange, disabled, busy }: { label: string; on: boolean; note: string; onChange: (v: boolean) => void; disabled?: boolean; busy?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled || busy} onClick={() => onChange(!on)}
        className={cx("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50", on ? "bg-emerald-500" : "bg-slate-300")}>
        <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
      </button>
      <span><span className="font-medium">{label}</span><span className="block text-muted">{note}</span></span>
    </div>
  );
}

/** Change your own password. */
function PasswordSection() {
  const toast = useToast();
  const [f, setF] = useState({ current: "", a: "", b: "" });
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.a !== f.b) return toast("The two new passwords don't match", "error");
    setBusy(true);
    try {
      await api("/api/auth/password", { body: { current: f.current, password: f.a } });
      setF({ current: "", a: "", b: "" });
      toast("Password changed. Your other devices are signed out.", "ok");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't change it", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={cx(SURFACE, "p-5")}>
      <p className="flex items-center gap-2 text-[15px] font-semibold"><KeyRound className="size-4" />Your password</p>
      <form onSubmit={(e) => void save(e)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <Input type="password" autoComplete="current-password" required placeholder="Current password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
        <Input type="password" autoComplete="new-password" required minLength={8} placeholder="New password (8+)" value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} />
        <Input type="password" autoComplete="new-password" required minLength={8} placeholder="New password again" value={f.b} onChange={(e) => setF({ ...f, b: e.target.value })} />
        <Button type="submit" loading={busy}>Change password</Button>
      </form>
      <p className="mt-2 text-[12px] text-muted">Forgot it? Sign out and use &quot;Forgot password?&quot; on the sign-in page.</p>
    </section>
  );
}

const ROLE_NOTE: Record<string, string> = {
  admin: "Everything except team and sending switches",
  operator: "Find, research, write and send messages",
  viewer: "Can look, can't change or send",
  owner: "Everything",
};

/** Owner only: add people (they get an email to set their password), change roles, remove. */
function TeamSection({ meId }: { meId: string }) {
  const toast = useToast();
  const team = useApi<{ users: Member[] }>("/api/team");
  const [f, setF] = useState({ name: "", email: "", role: "operator" });
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); } catch (e) { toast(e instanceof Error ? e.message : "Something went wrong", "error"); } finally { setBusy(null); void team.reload(); }
  };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void run("add", async () => {
      const r = await api<{ emailed: boolean; link: string }>("/api/team", { body: f });
      setLink({ email: f.email, url: r.link });
      toast(r.emailed ? `Invite emailed to ${f.email}` : "Account created, but the email couldn't be sent. Copy the link below and send it yourself.", r.emailed ? "ok" : "error");
      setF({ name: "", email: "", role: "operator" });
    });
  };
  const resend = (m: Member) => run(`resend-${m.id}`, async () => {
    const r = await api<{ emailed: boolean; link: string }>(`/api/team/${m.id}`, { method: "PATCH", body: { resend: true } });
    setLink({ email: m.email, url: r.link });
    toast(r.emailed ? `Password link emailed to ${m.email}` : "Email couldn't be sent. Copy the link below.", r.emailed ? "ok" : "error");
  });
  const members = team.data?.users ?? [];
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); toast("Link copied", "ok"); } catch { toast("Couldn't copy. Select the link and copy it.", "error"); } };
  return (
    <section className={cx(SURFACE, "p-5")}>
      <p className="flex items-center gap-2 text-[15px] font-semibold"><Users className="size-4" />Team</p>
      <p className="mt-1 text-[13px] text-muted">Add a person by email. They get a link to set their own password, so you never need to know it.</p>
      <form onSubmit={add} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.4fr_auto_auto]">
        <Input placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input type="email" required placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} aria-label="Role">
          <option value="operator">Operator</option><option value="viewer">Viewer</option><option value="admin">Admin</option>
        </Select>
        <Button type="submit" loading={busy === "add"} icon={<Mail className="size-3.5" />}>Add and invite</Button>
      </form>
      <p className="mt-1.5 text-[12px] text-muted">{ROLE_NOTE[f.role]}.</p>
      {link && (
        <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-slate-50 px-3 py-2 text-[12px]">
          <span className="shrink-0 text-muted">Link for {link.email}:</span>
          <code className="min-w-0 flex-1 truncate">{link.url}</code>
          <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => void copy(link.url)}>Copy</Button>
        </div>
      )}
      <div className="mt-3 divide-y divide-line/60">
        {members.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
            <span className="min-w-0 flex-1"><span className="font-medium">{m.name}</span>{m.id === meId && <span className="text-muted"> (you)</span>}<span className="block truncate text-[12px] text-muted">{m.email}</span></span>
            {m.role === "owner" ? <span className="rounded-[10px] bg-slate-100 px-2 py-1 text-[12px]">Owner</span> : (
              <>
                <Select className="h-8 w-32 text-[12.5px]" value={m.role} aria-label={`Role for ${m.email}`} disabled={busy === `role-${m.id}`}
                  onChange={(e) => { const role = e.target.value; void run(`role-${m.id}`, async () => { await api(`/api/team/${m.id}`, { method: "PATCH", body: { role } }); toast("Role changed", "ok"); }); }}>
                  <option value="operator">Operator</option><option value="viewer">Viewer</option><option value="admin">Admin</option>
                </Select>
                <Button size="sm" variant="secondary" loading={busy === `resend-${m.id}`} icon={<Mail className="size-3.5" />} onClick={() => void resend(m)}>Send password link</Button>
                {confirmDel === m.id ? (
                  <>
                    <Button size="sm" className="!bg-rose-600 hover:!bg-rose-700" loading={busy === `del-${m.id}`} icon={<Trash2 className="size-3.5" />}
                      onClick={() => void run(`del-${m.id}`, async () => { await api(`/api/team/${m.id}`, { method: "DELETE" }); setConfirmDel(null); toast(`${m.email} removed. They can't sign in any more.`, "ok"); })}>Yes, remove</Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmDel(null)}>Cancel</Button>
                  </>
                ) : <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => setConfirmDel(m.id)}>Remove</Button>}
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

type WaStatus = { connected: boolean; set: Record<string, boolean>; webhookUrl: string };

/**
 * Step-by-step guide for free WhatsApp replies through Meta's official WhatsApp Cloud API.
 * Shows which settings are filled in (never their values) and the webhook address to paste.
 */
function WhatsAppSection() {
  const toast = useToast();
  const wa = useApi<WaStatus>("/api/whatsapp/status");
  const [show, setShow] = useState(false);
  const copy = (t: string) => { void navigator.clipboard.writeText(t); toast("Copied", "ok"); };
  const d = wa.data;
  const steps: [string, React.ReactNode][] = [
    ["Create a Meta app", <>Open <b>developers.facebook.com</b> → My Apps → Create app. Choose the use case <b>“Connect with customers through WhatsApp”</b> and link (or create) your Meta Business account.</>],
    ["Get a number", <>In the app open <b>WhatsApp → API Setup</b>. Use Meta&apos;s free test number to try it, or add your own business number. A number used here can&apos;t stay in the WhatsApp phone app, so use a separate number. Copy the <b>Phone number ID</b>.</>],
    ["Make a permanent token", <>In <b>business.facebook.com → Settings → System users</b>, add a system user (Admin), assign your app, and <b>Generate token</b> with <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code>. (The token on the API Setup page expires after 24 hours.)</>],
    ["Copy the app secret", <>In the app: <b>App settings → Basic → App secret</b> → Show.</>],
    ["Add them on Render", <>Render → your service → <b>Environment</b>. Add <code>WHATSAPP_TOKEN</code>, <code>WHATSAPP_PHONE_NUMBER_ID</code>, <code>WHATSAPP_APP_SECRET</code>, <code>WHATSAPP_VERIFY_TOKEN</code> (make up any long random word) and <code>WHATSAPP_NUMBER</code> (the number with country code, e.g. 9198xxxxxxx). Save, then deploy.</>],
    ["Connect the webhook", <>Back in Meta: <b>WhatsApp → Configuration → Webhook → Edit</b>. Callback URL: the address below. Verify token: the same word as <code>WHATSAPP_VERIFY_TOKEN</code>. Verify and save, then <b>Subscribe</b> to the <code>messages</code> field.</>],
    ["Test it", <>From another phone, send “Hi” to that number. It appears in <b>Inbox</b> within seconds (a business is matched by its phone number).</>],
  ];
  return (
    <section id="whatsapp" className={cx(SURFACE, "scroll-mt-6 p-5")}>
      <div className="flex items-start gap-3">
        <div className="grid size-9 place-items-center rounded-[10px] bg-emerald-50 text-emerald-700"><MessageCircle className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">WhatsApp replies in Vibly</p>
          <p className="mt-1 text-[13px] text-muted">
            {d?.connected ? "Connected. WhatsApp messages to your business number arrive in Inbox, and you can answer them from Vibly."
              : "Free with Meta's official WhatsApp Cloud API: messages businesses send you, and your answers within 24 hours, cost nothing. About 15 minutes to set up."}
          </p>
        </div>
        <span className={cx("rounded-[10px] px-2 py-0.5 text-[11.5px] font-medium", d?.connected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>{d ? (d.connected ? "Connected" : "Not connected") : "…"}</span>
      </div>
      {d && (
        <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
          {Object.entries(d.set).map(([k, v]) => (
            <span key={k} className={cx("inline-flex items-center gap-1 rounded-[10px] border px-2 py-0.5", v ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-line bg-slate-50 text-muted")}>
              {v ? <Check className="size-3" /> : <X className="size-3" />}{k}
            </span>
          ))}
        </div>
      )}
      {d && (
        <div className="mt-3 flex items-center gap-2 rounded-[10px] border border-line/70 bg-slate-50 px-3 py-2 text-[12.5px]">
          <span className="shrink-0 text-muted">Webhook address:</span>
          <code className="min-w-0 flex-1 truncate">{d.webhookUrl}</code>
          <Button size="sm" variant="ghost" icon={<Copy className="size-3.5" />} onClick={() => copy(d.webhookUrl)}>Copy</Button>
        </div>
      )}
      <button onClick={() => setShow((v) => !v)} className="mt-3 text-[13px] font-medium text-sky-700 hover:underline">{show ? "Hide the steps" : d?.connected ? "Show the setup steps" : "Show me how (7 steps)"}</button>
      {show && (
        <ol className="mt-3 space-y-2.5">
          {steps.map(([t, body], i) => (
            <li key={t} className="flex gap-3 text-[13px]">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-600 text-[11.5px] font-semibold text-white">{i + 1}</span>
              <span><span className="font-medium">{t}.</span> <span className="text-ink/80">{body}</span></span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-3 rounded-[10px] bg-amber-50/70 px-3 py-2 text-[12.5px] text-amber-900">
        <b>Good to know:</b> only messages sent <b>to this business number</b> come into Vibly. If you message someone from your personal WhatsApp, their answer goes to your phone (paste it into the conversation instead).
        Vibly never starts new WhatsApp chats from this number, because Meta charges for that. Point people to it instead: the &quot;Chat on WhatsApp&quot; button on every sample page uses <code>WHATSAPP_NUMBER</code>.
      </div>
    </section>
  );
}
