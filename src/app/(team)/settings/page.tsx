"use client";
import { useState } from "react";
import { Activity, AlertTriangle, Bot, Check, ListChecks, RefreshCw, Send, Settings as SettingsIcon, Square, X } from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { Button, Input, PageHeader, SURFACE, cx, useToast } from "@/components/ui";

type AiStatus = {
  state: "ready" | "not_configured" | "no_budget" | "budget_used"; message: string; provider: string; providerLabel: string; model: string; configured: boolean;
  free: boolean; fallbacks: { id: string; label: string; model: string }[]; requestsToday: number; dailyCap: number;
  budgetUsd: number; spentUsd: number; prices: { model: string; inputPerMillion: number; outputPerMillion: number };
  estimates: { action: string; usd: number }[]; note: string;
};
type Settings = { sendingEnabled: boolean; autoReply: boolean; emailConfigured: boolean };
type System = { database: string; discovery: string; ai: string; email: string; whatsapp: string; storage: string; costs: { totalUsd: number; rows: { provider: string; unit: string; q: number; usd: number; calls: number }[] } };
type Run = { id: string; title: string; status: string; steps: number; progress: string; error: string | null; updated_at: string };
type Me = { permissions: string[] };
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
            {([["Database", sys.data.database], ["Finding businesses", sys.data.discovery], ["AI", sys.data.ai], ["Email", sys.data.email], ["WhatsApp", sys.data.whatsapp], ["File storage", sys.data.storage]] as const).map(([k, v]) => {
              const off = /not set up|not configured|sample|local disk|off|\$0/i.test(v);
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
