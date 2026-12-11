"use client";
import Link from "next/link";
import { useState } from "react";
import { ChartColumn, ScanSearch, FileSearch, Gauge, MailX, MessageSquareReply, Sparkles, Paperclip } from "lucide-react";
import { RobotHead } from "robot-heads";
import { useApi } from "@/lib/client";
import { AssistantChat, type OrbState } from "@/components/assistant";
import { cx } from "@/components/ui";
import { GRADIENTS, KpiCard, KpiShell, Mark, MiniStat, fmtPct } from "@/components/kpi";

type Overview = {
  totals: { businesses: number; reached: number; answered: number; positive: number; withEmail: number; noEmail: number; lost: number; aiReplies: number; outSent: number; received: number; demos: number; attention: number; drafts: number };
  kpis: {
    research: { pct: number; done: number; waiting: number };
    replies: { pct: number; done: number; waiting: number };
    unreachable: { pct: number; found: number; total: number };
    conversion: { pct: number; interested: number; onboarded: number; lost: number; drafts: number };
    sending: { pct: number; sentToday: number; limit: number; emailFound: number; auto: number };
  };
  pipeline: { id: string; label: string; value: number }[];
  activity: { day: string; out: number; in: number }[];
  top: { id: string; name: string; category: string; area: string; status: string; score: number; rating: number | null }[];
  systems: { key: string; label: string; ok: boolean }[];
  sending: { sentToday: number; limit: number };
};

const ANGLES = [-75, -45, -15, 15, 45, 75];
const STATUS_PILL: Record<string, string> = {
  new: "bg-slate-100 text-slate-600", drafted: "bg-violet-100 text-violet-700", contacted: "bg-sky-100 text-sky-700",
  replied: "bg-amber-100 text-amber-700", interested: "bg-emerald-100 text-emerald-700", onboarded: "bg-emerald-100 text-emerald-700",
};
const initials = (s: string) => s.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** Overview: the first screen after sign-in. Aggregated KPIs across every vendor, plus the assistant. */
export default function OverviewPage() {
  const o = useApi<Overview>("/api/overview");
  const [face, setFace] = useState<OrbState>("idle");
  const d = o.data;
  const online = d?.systems.filter((s) => s.ok).length ?? 0;
  const max = Math.max(1, ...(d?.pipeline.map((p) => p.value) || [1]));
  const sorted = [...(d?.pipeline || [])].map((p) => p.value).sort((a, b) => b - a);

  const top = d?.top || [];
  const total = (d?.pipeline || []).reduce((a, p) => a + p.value, 0);

  return (
    <div className="pb-2">
      <div className="mx-auto max-w-[1440px]">
        {/* Title row */}
        <div className="page-in flex flex-wrap items-end justify-between gap-4 pb-5 pt-3">
          <div>
            <p className="text-[14px] font-light text-white/90 [text-shadow:0_1px_8px_rgba(30,64,175,0.25)]">Aggregated Client Metrics</p>
            <h1 className="mt-1 text-[44px] font-medium leading-[1.05] tracking-[-0.02em] text-white [text-shadow:0_2px_18px_rgba(30,64,175,0.3)] md:text-[52px]">All Client Data</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <Link href="/discovery" className="flex h-9 items-center gap-2 rounded-[10px] bg-[#0f1b2d] px-4 text-[13px] font-medium text-white shadow-[0_10px_24px_-12px_rgba(15,27,45,0.6)] transition hover:bg-[#1e2d45]"><ScanSearch className="size-4" />Find businesses</Link>
            <span className="glass-strong rounded-[10px] px-3.5 py-2 text-muted">Sent today: <b className="font-medium text-ink">{d?.sending.sentToday ?? 0}/{d?.sending.limit ?? 0}</b></span>
            <span className="glass-strong rounded-[10px] px-3.5 py-2 text-muted">Systems: <b className="font-medium text-ink">{online}/{d?.systems.length ?? 0}</b></span>
            <span className="glass-strong flex items-center gap-1.5 rounded-[10px] py-2 pl-3.5 pr-2 text-muted">Status: <span className={cx("rounded-[10px] px-2 py-0.5 font-medium", online === d?.systems.length ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700")}>{online === d?.systems.length ? "Live" : "Setup needed"}</span></span>
          </div>
        </div>

        {/* Hero panel: pipeline legend | robot fan | top vendors, aligned on one row */}
        <div className="glass page-in grid grid-cols-[minmax(0,1fr)] items-stretch gap-6 rounded-[10px] p-5 shadow-[0_24px_60px_-30px_rgba(30,64,175,0.45)] lg:grid-cols-[minmax(0,1fr)_400px_minmax(0,1fr)] lg:p-6">
          <div className="flex min-w-0 flex-col">
            <p className="flex items-baseline justify-between px-2 text-[13px] font-medium text-[#0f1b2d]">Pipeline stages<span className="text-[11.5px] font-normal text-[#1e3a5f]/60">{total} vendors</span></p>
            <div className="mt-3 flex flex-1 flex-col justify-between gap-1">
              {(d?.pipeline || []).map((p) => {
                const deep = p.value > 0 && p.value >= (sorted[1] ?? 0);
                return (
                  <Link key={p.id} href={`/leads?status=${p.id}`} className="group flex items-center gap-3 rounded-[10px] px-2 py-1.5 transition hover:bg-white/60">
                    <span className={cx("h-4 w-2.5 rounded-[10px]", deep ? "bg-gradient-to-b from-blue-300 to-blue-600" : "bg-gradient-to-b from-white to-sky-300 ring-1 ring-white")} />
                    <span className="w-24 text-[13px] text-[#0f1b2d]/80">{p.label}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-[10px] bg-white/60"><span className="block h-full rounded-[10px] bg-gradient-to-r from-sky-300 to-blue-600 transition-all duration-700" style={{ width: `${(p.value / max) * 100}%` }} /></span>
                    <span className="w-8 text-right text-[13px] font-medium tabular-nums text-[#0f1b2d]">{p.value}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Glass fan: equal bars, evenly spread, centred on the robot. Deeper blue = busier stage. */}
          <div className="relative mx-auto h-[280px] w-full max-w-[400px] self-center overflow-hidden sm:overflow-visible">
            {(d?.pipeline || []).map((p, i) => {
              const deep = p.value > 0 && p.value >= (sorted[1] ?? 0);
              return (
                <Link key={p.id} href={`/leads?status=${p.id}`} title={`${p.label}: ${p.value}`}
                  className={cx("fan-bar group absolute bottom-[140px] left-1/2 -ml-[26px] h-[112px] w-[52px] rounded-[10px]", deep ? "glass-bar deep" : "glass-bar")}
                  style={{ ["--a" as string]: `${ANGLES[i]}deg`, ["--r" as string]: "70px", ["--d" as string]: `${i * 70}ms` }}>
                  <span className="absolute inset-x-1.5 top-1.5 h-4 rounded-[10px] bg-white/80 blur-[1px]" />
                  <span className="absolute inset-x-0 bottom-2.5 text-center text-[12px] font-semibold text-white opacity-0 transition group-hover:opacity-100 [text-shadow:0_1px_4px_rgba(0,0,0,.35)]">{p.value}</span>
                </Link>
              );
            })}
            <div className="absolute bottom-0 left-1/2 z-10 -translate-x-1/2"><RobotHead state={face} size={140} aria-label={`Vibly, ${face}`} /></div>
          </div>

          <div className="flex min-w-0 flex-col">
            <p className="flex items-baseline justify-between px-2.5 text-[13px] font-medium text-[#0f1b2d]">Top vendors<Link href="/leads" className="text-[11.5px] font-normal text-[#1e3a5f]/60 hover:text-[#0f1b2d]">View all</Link></p>
            <div className="mt-3 flex flex-1 flex-col justify-between gap-1">
              {top.length === 0 && <p className="text-[13px] text-[#1e3a5f]/60">No vendors yet.</p>}
              {top.map((v, i) => (
                <Link key={v.id} href={`/leads?q=${encodeURIComponent(v.name)}`} className={cx("flex items-center gap-3 rounded-[10px] px-2.5 py-2 transition", i === 0 ? "bg-white shadow-[0_10px_24px_-14px_rgba(30,64,175,0.5)]" : "hover:bg-white/60")}>
                  <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold", i === 0 ? "bg-gradient-to-br from-sky-400 to-blue-600 text-white" : "bg-white/80 text-[#1e3a5f]")}>{initials(v.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-[#0f1b2d]">{v.name}</span>
                    <span className="block truncate text-[11px] text-[#1e3a5f]/60">{v.category} · {v.area}</span>
                  </span>
                  <span className={cx("hidden rounded-[10px] px-2 py-0.5 text-[10.5px] font-medium sm:inline", STATUS_PILL[v.status] || "bg-slate-100 text-slate-600")}>{v.status === "onboarded" ? "details in" : v.status}</span>
                  <span className="flex w-10 items-center justify-end gap-1 text-[13px] font-medium tabular-nums text-[#0f1b2d]">{v.score}<Mark tone="green" /></span>
                </Link>
              ))}
            </div>
          </div>
        </div>

      <section className="sheet page-in mt-5 px-4 pb-5 pt-5 md:px-5">
        {!d ? <p className="py-20 text-center text-muted">Loading overview…</p> : (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(320px,1.15fr)]">
            <div className="grid min-w-0 gap-5">
              <div className="grid gap-5 lg:grid-cols-3">
                <KpiCard icon={<FileSearch className="size-4" />} title="Research Coverage" sub={`${d.totals.businesses} businesses in the pipeline`} href="/leads?status=new" tone="green"
                  value={fmtPct(d.kpis.research.pct)} pct={d.kpis.research.pct}
                  left={{ label: "Researched", value: d.kpis.research.done }} right={{ label: "Waiting", value: d.kpis.research.waiting }} />
                <KpiCard icon={<MessageSquareReply className="size-4" />} title="Reply Rate" sub={`${d.totals.reached} businesses contacted`} href="/leads?status=replied" tone="blue"
                  value={fmtPct(d.kpis.replies.pct)} pct={d.kpis.replies.pct}
                  left={{ label: "Answered", value: d.kpis.replies.done }} right={{ label: "No reply yet", value: d.kpis.replies.waiting }} />
                <KpiCard icon={<MailX className="size-4" />} title="No Public Email" sub="Need a call or WhatsApp" href="/leads" tone="rose" mark="down"
                  value={fmtPct(d.kpis.unreachable.pct)} pct={d.kpis.unreachable.pct}
                  left={{ label: "Found", value: d.kpis.unreachable.found }} right={{ label: "Total", value: d.kpis.unreachable.total }} />
              </div>

              <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
                <Activity d={d} />
                <KpiShell icon={<Gauge className="size-4" />} title="Usage Rate" sub="Today's email limit and automation" href="/leads?status=drafted" tone="violet">
                  <div className="mt-6 flex flex-wrap items-end gap-6">
                    <span className={cx("text-grad bg-gradient-to-r text-[40px] font-light leading-none", GRADIENTS.violet.text)}>{fmtPct(d.kpis.sending.pct)}</span>
                    <div className="ml-auto flex gap-6">
                      <MiniStat value={`${Math.round(d.kpis.sending.emailFound)}%`} label="Emails found" tone="green" />
                      <MiniStat value={`${Math.round(d.kpis.sending.auto)}%`} label="Auto replies" tone="rose" kind="down" />
                    </div>
                  </div>
                  <div className="mt-5 flex gap-1">
                    {Array.from({ length: Math.min(40, Math.max(10, d.kpis.sending.limit)) }).map((_, i, a) => (
                      <span key={i} className={cx("grow-up h-9 flex-1 rounded-[10px]", i < Math.round((d.kpis.sending.sentToday / Math.max(1, d.kpis.sending.limit)) * a.length) ? "bg-gradient-to-t from-violet-500 to-fuchsia-300" : "bg-violet-100/70")} style={{ ["--d" as string]: `${i * 12}ms` }} />
                    ))}
                  </div>
                  <p className="mt-2 flex justify-between text-[11.5px] text-muted"><span>{d.kpis.sending.sentToday} sent today</span><span>limit {d.kpis.sending.limit}</span></p>
                  <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
                    {[["Interested", d.kpis.conversion.interested, "green"], ["Details in", d.kpis.conversion.onboarded, "blue"], ["Drafts", d.kpis.conversion.drafts, "amber"]].map(([l, v, t]) => (
                      <div key={l as string} className="rounded-[10px] bg-white/80 px-3 py-2.5 ring-1 ring-line/70">
                        <p className={cx("text-grad bg-gradient-to-r text-[22px] font-light leading-none", GRADIENTS[t as "green"].text)}>{v as number}</p>
                        <p className="mt-1 text-[11px] text-muted">{l as string}</p>
                      </div>
                    ))}
                  </div>
                </KpiShell>
              </div>
            </div>

            {/* AI Assistant. On wide screens the panel is taken out of the flow (absolute) so the KPI
                cards alone set the row height; the chat scrolls inside it and never stretches the cards. */}
            <div className="relative h-[620px] xl:h-auto xl:min-h-[560px]">
            <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[10px] border border-line/80 bg-white p-5 shadow-[0_14px_36px_-22px_rgba(30,64,175,0.35)]">
              <div className="mb-4 flex items-center gap-2">
                <Sparkles className="size-4 text-brand" /><p className="text-[15px] font-medium">AI Assistant</p>
                <Link href="/home" className="ml-auto grid size-9 place-items-center rounded-full border border-line hover:text-brand" aria-label="Open the full assistant"><Paperclip className="size-4" /></Link>
              </div>
              <div className="mb-3 flex items-center gap-3 rounded-[10px] bg-gradient-to-br from-sky-50 to-white p-3 ring-1 ring-line/70">
                <RobotHead state={face} size={46} antenna={false} floorShadow={false} />
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium">Vibly</p>
                  <p className="truncate text-[11.5px] text-muted">{face === "idle" ? "Online · ask me anything" : face}</p>
                </div>
              </div>
              <AssistantChat className="min-h-0 flex-1" onState={setFace}
                suggestions={["Give me a status report", "What needs my attention?", "Research the top 5"]}
                initial={[{ role: "assistant", text: `Here's your overview: ${d.totals.businesses} businesses, ${d.totals.reached} contacted, ${d.totals.answered} answered. Ask me for details or tell me what to do next.` }]} />
            </div>
            </div>
          </div>
        )}
      </section>
      </div>
    </div>
  );
}

/** Messages sent and received per day over the last 14 days, drawn as thin spikes. */
function Activity({ d }: { d: Overview }) {
  const peak = Math.max(1, ...d.activity.map((a) => Math.max(a.out, a.in)));
  const total = d.activity.reduce((s, a) => s + a.out + a.in, 0);
  return (
    <KpiShell icon={<ChartColumn className="size-4" />} title="Outreach Activity" sub="Messages over the last 14 days" href="/leads?status=contacted" tone="green">
      <div className="mt-6 flex flex-wrap items-start gap-6">
        <div>
          <p className={cx("text-grad bg-gradient-to-r text-[40px] font-light leading-none", GRADIENTS.green.text)}>{total}</p>
          <p className="mt-1.5 text-[11.5px] text-muted">messages in 14 days</p>
        </div>
        <div className="ml-auto grid grid-cols-2 gap-x-6 gap-y-3">
          <MiniStat value={d.totals.outSent} label="Sent" tone="green" />
          <MiniStat value={d.totals.received} label="Received" tone="blue" />
          <MiniStat value={d.totals.aiReplies} label="AI replies" tone="violet" />
          <MiniStat value={d.totals.lost} label="Lost" tone="rose" kind="down" />
        </div>
      </div>
      <div className="mt-auto flex h-[110px] items-end justify-between gap-1 border-b border-dashed border-line pb-1 pt-6">
        {d.activity.map((a, i) => (
          <div key={a.day} className="flex h-full flex-1 items-end justify-center gap-[3px]" title={`${a.day}: ${a.out} sent, ${a.in} received`}>
            {[["out", a.out, "from-emerald-400 to-teal-200", "bg-emerald-400"], ["in", a.in, "from-sky-500 to-sky-200", "bg-sky-500"]].map(([k, v, g, dot]) => (
              <div key={k as string} className="relative flex h-full w-[3px] items-end">
                <span className={cx("grow-up w-full rounded-[10px] bg-gradient-to-t", g as string)} style={{ height: `${Math.max(6, ((v as number) / peak) * 100)}%`, ["--d" as string]: `${i * 30}ms` }} />
                {(v as number) > 0 && (v as number) === peak && <span className={cx("absolute left-1/2 size-2.5 -translate-x-1/2 rounded-full ring-2 ring-white", dot as string)} style={{ bottom: `calc(${((v as number) / peak) * 100}% - 4px)` }} />}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="mt-1.5 flex justify-between text-[11px] text-muted"><span>{d.activity[0]!.day.slice(5)}</span><span className="flex items-center gap-3"><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-400" />Sent</span><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-sky-500" />Received</span></span><span>Today</span></p>
    </KpiShell>
  );
}
