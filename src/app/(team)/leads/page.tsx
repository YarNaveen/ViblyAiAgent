"use client";
import { Fragment, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle, Check, ChevronDown, FileSearch, Plus, Radar, ExternalLink, Globe, Mail, MapPin, MessageCircle, Phone, Search, Send, Sparkles, Star, Target, Trash2, UserCheck, X,
} from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { stripPrices } from "@/lib/outreach/prices";
import { RobotHead } from "robot-heads";
import { Badge, Button, Input, Modal, PageHeader, Popover, SURFACE, Select, Textarea, cx, useToast } from "@/components/ui";
import { GRADIENTS, StatCard, StatRow, type Tone } from "@/components/kpi";

type Draft = { id: string; subject: string; body: string; channel: "email" | "manual" | "whatsapp"; needs_human: number } | null;
type LeadRow = {
  id: string; name: string; category: string; area: string; address: string; phone: string; email: string; website: string; maps_url: string;
  rating: number | null; reviews: number | null; gaps: string[]; score: number; status: string; demo: number; notes: string; token: string;
  last_contact_at: string | null; updated_at: string; research_status: string; source: string; job_id: string | null; description: string; draft: Draft; last: { direction: string; body: string; created_at: string } | null;
  /** WhatsApp number to open (the test number in test mode) and the draft with links filled in. */
  wa: string; waText: string;
  /** Email open/click tracking over every email we sent this business. */
  track: Track | null;
};
type Track = { sent: number; sentAt: string | null; opens: number; openedAt: string | null; lastOpenedAt: string | null; clicks: number; clickedAt: string | null };
type Data = {
  leads: LeadRow[]; counts: Record<string, number>;
  config: { places: boolean; discovery?: string; email: boolean; sendingOn?: boolean; llm: boolean; aiReason?: string; tracking?: boolean; inbound: boolean; publicUrl: string; company: string; from: string; address: string };
  sending: { sentToday: number; limit: number; waiting: number; on?: boolean };
};
type Msg = { id: string; direction: "out" | "in"; channel: string; subject: string; body: string; status: string; intent: string | null; needs_human: number; author: string; external_id: string | null; error: string | null; created_at: string; open_count?: number; opened_at?: string | null; last_opened_at?: string | null; click_count?: number; clicked_at?: string | null };
type Status = "verified" | "assumption";
type Report = {
  overview: string; category: string; products_services: string[];
  marketing_presence: { channel: string; observation: string; status: Status; source: string }[];
  gaps: { gap: string; why: string; status: Status; source: string }[];
  recommended_services: { service: string; reason: string }[];
  campaign_idea: { title: string; description: string; occasion: string };
  first_sample: { type: string; concept: string; headline: string };
  score: number; confidence: string; confidence_reason: string;
  facts: { statement: string; status: Status; source: string }[];
};
type Research = { id: string; status: string; engine: string; error: string | null; created_at: string; finished_at: string | null; report: Report | null; sources: { label: string; url: string; kind: string; fetchedAt: string | null }[] } | null;
type Detail = { research: Research; lead: LeadRow; messages: Msg[]; details: (Record<string, unknown> & { products?: { name: string; price: string; description: string }[] }) | null; links: { sample: string; join: string; waTo?: string; websites?: string; test?: { email: string; phone: string } | null } };

const TABS: { id: string; label: string }[] = [
  { id: "", label: "All" }, { id: "attention", label: "Needs you" }, { id: "new", label: "New" }, { id: "drafted", label: "Drafted" }, { id: "contacted", label: "Contacted" },
  { id: "opened", label: "Opened" }, { id: "unopened", label: "Not opened" },
  { id: "replied", label: "Replied" }, { id: "interested", label: "Interested" }, { id: "onboarded", label: "Details received" }, { id: "not_interested", label: "Not interested" }, { id: "unsubscribed", label: "Unsubscribed" },
];
/** Stages shown in the "More…" list instead of as tabs. */
const MORE_TABS = ["not_interested", "unsubscribed"];
const STATUS_TONE: Record<string, "gray" | "blue" | "violet" | "amber" | "green" | "red" | "pink"> = {
  new: "gray", drafted: "violet", contacted: "blue", replied: "amber", interested: "pink", onboarded: "green", not_interested: "gray", unsubscribed: "red",
};
const SUGGESTIONS = ["Restaurants", "Jewellery shops", "Beauty salons", "Gyms", "Boutiques", "Hotels", "Bakeries", "Dental clinics"];

/** Each vendor gets a steady avatar colour from its name. */
const AVATARS = ["from-sky-400 to-blue-600", "from-violet-400 to-fuchsia-500", "from-emerald-400 to-teal-500", "from-rose-400 to-orange-400", "from-amber-400 to-orange-500"];
const avatar = (name: string) => AVATARS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATARS.length];
const scoreTone = (n: number): Tone => (n >= 70 ? "green" : n >= 40 ? "amber" : "rose");
const initials = (s: string) => s.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
/** True on screens wide enough for the side-by-side list and details. */
function useWide() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(min-width: 1024px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => true,
  );
}

export default function LeadsPage() {
  return <Suspense fallback={null}><Leads /></Suspense>;
}


function Leads() {
  const toast = useToast();
  const params = useSearchParams();
  const job = params.get("job") || "";
  const urlTab = params.get("status") || "";
  const [picked, setPicked] = useState({ url: urlTab, tab: urlTab });
  const tab = picked.url === urlTab ? picked.tab : urlTab;
  const setTab = (t: string) => setPicked({ url: urlTab, tab: t });
  const [q, setQ] = useState(params.get("q") || "");
  const d = useApi<Data>(`/api/leads?status=${tab}&q=${encodeURIComponent(q)}${job ? `&job=${job}` : ""}`);
  const [find, setFind] = useState({ query: "", location: "", limit: "20" });
  const [busy, setBusy] = useState<string | null>(null);
  /** Bumped after bulk Write/Send so the open vendor panel reloads and shows the new draft or status. */
  const [panelVersion, setPanelVersion] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const wide = useWide();

  const leads = d.data?.leads || [];
  const chosen = leads.filter((l) => sel.has(l.id));
  const canDraft = chosen.filter((l) => ["new", "drafted"].includes(l.status));
  const canSend = chosen.filter((l) => l.email && l.draft && l.draft.channel === "email" && !l.draft.needs_human);
  const canWa = chosen.filter((l) => l.wa && l.draft && l.waText && !l.draft.needs_human);
  const needDraft = chosen.filter((l) => !l.draft && ["new", "drafted"].includes(l.status));
  const withEmail = chosen.filter((l) => l.email).length;
  const phoneOnly = chosen.filter((l) => !l.email && l.wa).length;
  const noContact = chosen.length - withEmail - phoneOnly;
  const [waQueue, setWaQueue] = useState<LeadRow[] | null>(null);
  const canResearch = chosen.filter((l) => !["queued", "running"].includes(l.research_status));
  const researching = leads.some((l) => ["queued", "running"].includes(l.research_status));
  const { reload } = d;
  useEffect(() => {
    if (!researching) return;
    const t = setInterval(() => void reload(), 3000);
    return () => clearInterval(t);
  }, [researching, reload]);
  const research = async () => {
    setBusy("research");
    try {
      const r = await api<{ queued: number }>("/api/research", { body: { ids: canResearch.map((l) => l.id) } });
      toast(`Researching ${r.queued} businesses. Reports appear as each finishes.`, "ok");
      setSel(new Set());
      void d.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't start research", "error");
    } finally {
      setBusy(null);
    }
  };
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("search");
    try {
      const r = await api<{ found: number; added: number; skipped: number; demo: boolean }>("/api/leads/search", { body: { ...find, limit: Number(find.limit) } });
      toast(`${r.added} new businesses added${r.skipped ? `, ${r.skipped} already in your list` : ""}${r.demo ? " (sample data: add a Google Places key for real businesses)" : ""}`, "ok");
      setTab("new");
      void d.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Search failed", "error");
    } finally {
      setBusy(null);
    }
  };
  const draft = async () => {
    setBusy("draft");
    try {
      const r = await api<{ drafted: number; errors: string[] }>("/api/leads/draft", { body: { ids: canDraft.map((l) => l.id) } });
      toast(`${r.drafted} messages written. Review them, then approve.${r.errors.length ? ` ${r.errors.length} failed.` : ""}`, r.errors.length ? "error" : "ok");
      setTab("drafted");
      void d.reload();
      setPanelVersion((v) => v + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't write messages", "error");
    } finally {
      setBusy(null);
    }
  };
  const approve = async (ids: string[]) => {
    setBusy("send");
    try {
      const r = await api<{ sent: number; failed: number; held?: number; waiting: number; note?: string }>("/api/leads/approve", { body: { messageIds: ids } });
      toast(r.note || `${r.sent} sent${r.held ? `, ${r.held} approved and held` : ""}${r.waiting ? `, ${r.waiting} waiting for tomorrow's limit` : ""}${r.failed ? `, ${r.failed} failed` : ""}`, r.failed ? "error" : "ok");
      setSel(new Set());
      void d.reload();
      setPanelVersion((v) => v + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't send", "error");
    } finally {
      setBusy(null);
    }
  };

  const cfg = d.data?.config;
  const counts = d.data?.counts || {};
  const current = open ?? (wide ? leads[0]?.id ?? null : null);
  const setupIssues = cfg ? [cfg.places, cfg.email, cfg.sendingOn !== false, cfg.inbound].filter((x) => !x).length : 0;
  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100vh-32px)]">
      <PageHeader title="Vendors" subtitle="Review, research and message businesses. Nothing is sent until you approve." icon={<Target className="size-5" />}
        actions={<>
          {cfg && (
            <Popover width={380} trigger={() => (
              <button className={cx("flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-[12.5px] font-medium", setupIssues ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-800")}>
                {setupIssues ? <AlertTriangle className="size-3.5" /> : <Check className="size-3.5" />}{setupIssues ? "Setup needed" : "Live"}<ChevronDown className="size-3.5" />
              </button>
            )}>
              <p className="mb-2 text-[13px] font-medium">Setup</p>
              <div className="flex flex-col gap-1.5 text-[13px]">
                <Pill ok={cfg.places} on={cfg.discovery === "osm" ? "Finding businesses on OpenStreetMap (free)" : "Google Places connected"} off="Sample businesses (DISCOVERY_SOURCE=demo)" />
                <Pill ok={cfg.email} on={`Email from ${cfg.from}`} off="No email service: approved emails are held (add RESEND_API_KEY + OUTREACH_FROM)" />
                <Pill ok={cfg.sendingOn !== false} on="Sending is on" off="Sending is off: approved messages wait (owner turns it on)" />
                <Pill ok={cfg.llm} on="Claude writes messages" off="Free template messages (Claude needs a key and an AI budget)" />
                <Pill ok={cfg.inbound} on="Email replies arrive here automatically" off="Email replies: connect the Gmail helper (Settings)" />
                {cfg.email && !cfg.address && <Pill ok={false} on="" off="Add OUTREACH_ADDRESS (your business address in emails)" />}
              </div>
              <p className="mt-3 text-[12px] text-muted">Sent today {d.data?.sending.sentToday}/{d.data?.sending.limit}{d.data?.sending.waiting ? ` · ${d.data.sending.waiting} queued` : ""}</p>
            </Popover>
          )}
          <Popover width={380} open={finding} onOpenChange={setFinding} trigger={() => <Button variant="dark" icon={<Plus className="size-4" />}>Find businesses</Button>}>
            <form onSubmit={(e) => void search(e).then(() => setFinding(false))} className="space-y-2.5">
              <p className="text-[13px] font-medium">Find new businesses</p>
              <Input required placeholder="Type of business, e.g. Restaurants" value={find.query} onChange={(e) => setFind({ ...find, query: e.target.value })} />
              <Input required placeholder="Area, e.g. Kukatpally, Hyderabad" value={find.location} onChange={(e) => setFind({ ...find, location: e.target.value })} />
              <div className="flex flex-wrap gap-1">{SUGGESTIONS.map((x) => <button type="button" key={x} onClick={() => setFind({ ...find, query: x })} className={cx("rounded-[10px] border px-2.5 py-0.5 text-[11.5px] transition", find.query === x ? "border-blue-600 bg-blue-600 text-white" : "border-line text-muted hover:text-ink")}>{x}</button>)}</div>
              <div className="flex gap-2">
                <Select value={find.limit} onChange={(e) => setFind({ ...find, limit: e.target.value })}>{["10", "20", "40", "60"].map((n) => <option key={n} value={n}>{n} results</option>)}</Select>
                <Button type="submit" variant="dark" className="shrink-0" loading={busy === "search"} icon={<Search className="size-4" />}>Search</Button>
              </div>
              <p className="text-[11.5px] text-muted">For bigger searches across many categories, use <Link href="/discovery" className="text-blue-700 hover:underline">Discovery</Link>.</p>
            </form>
          </Popover>
        </>} />

      <StatRow>
        {([
          ["attention", "Needs you", counts.attention ?? 0, "rose", <AlertTriangle key="i" />, "waiting on you"],
          ["drafted", "Ready to approve", counts.drafted ?? 0, "violet", <Sparkles key="i" />, "AI drafts"],
          ["replied", "Replied", (counts.replied ?? 0) + (counts.interested ?? 0), "amber", <MessageCircle key="i" />, `${counts.interested ?? 0} interested`],
          ["onboarded", "Details received", counts.onboarded ?? 0, "green", <UserCheck key="i" />, `of ${counts.all ?? 0}`],
        ] as [string, string, number, Tone, React.ReactNode, string][]).map(([id, label, value, tone, icon, sub]) => (
          <StatCard key={id} icon={icon} label={label} value={value} tone={tone} sub={sub} active={tab === id}
            onClick={() => { setTab(tab === id ? "" : id); setSel(new Set()); setOpen(null); }} />
        ))}
      </StatRow>

      {/* Toolbar: status tabs + search in one row */}
      <div className={cx("page-in flex flex-wrap items-center gap-2 p-1.5", SURFACE)}>
        <div className="no-scrollbar fade-x flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
          {TABS.filter((t) => !MORE_TABS.includes(t.id)).map((t) => (
            <button key={t.id} onClick={() => { setTab(t.id); setSel(new Set()); setOpen(null); }} className={cx("flex shrink-0 items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] transition", tab === t.id ? "bg-[#0f1b2d] text-white" : "text-ink/65 hover:bg-slate-100 hover:text-ink", t.id === "attention" && (counts.attention || 0) > 0 && tab !== t.id && "text-rose-600")}>
              {t.label}<span className={cx("text-[11px] tabular-nums", tab === t.id ? "text-white/60" : "opacity-60")}>{counts[t.id || "all"] ?? 0}</span>
            </button>
          ))}
        </div>
        {/* Stages you rarely need: a list at the end of the tabs */}
        <select aria-label="More stages" value={MORE_TABS.includes(tab) ? tab : ""} onChange={(e) => { if (e.target.value) { setTab(e.target.value); setSel(new Set()); setOpen(null); } }}
          className={cx("shrink-0 cursor-pointer rounded-[10px] border-0 py-1.5 pl-3 pr-7 text-[12.5px] outline-none transition", MORE_TABS.includes(tab) ? "w-auto bg-[#0f1b2d] text-white" : "w-[86px] bg-transparent text-ink/65 hover:bg-slate-100")}>
          <option value="" disabled>More…</option>
          {TABS.filter((t) => MORE_TABS.includes(t.id)).map((t) => <option key={t.id} value={t.id} className="text-ink">{t.label} ({counts[t.id] ?? 0})</option>)}
        </select>
        {job && <Link href="/leads" className="flex shrink-0 items-center gap-1 rounded-[10px] bg-blue-50 px-3 py-1.5 text-[12px] text-blue-700"><Radar className="size-3.5" />One discovery job<X className="size-3.5" /></Link>}
        <div className="flex h-9 w-full items-center gap-2 rounded-[10px] bg-slate-100/80 px-3 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-200 sm:w-60">
          <Search className="size-4 text-muted" />
          <input className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" placeholder="Search vendors" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button onClick={() => setQ("")} aria-label="Clear search"><X className="size-3.5 text-muted" /></button>}
        </div>
      </div>

      {/* List | details */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(340px,0.8fr)_minmax(0,1.3fr)]">
        <div className={cx("page-in flex min-h-[360px] flex-col overflow-hidden", SURFACE)}>
          <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-[12px] text-muted">
            <input type="checkbox" className="size-4 accent-[#2563eb]" checked={leads.length > 0 && chosen.length === leads.length} onChange={(e) => setSel(e.target.checked ? new Set(leads.map((l) => l.id)) : new Set())} aria-label="Select all" />
            {chosen.length === 0 ? <span>{leads.length} vendors · tick businesses to write to many at once</span> : (
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="flex items-center gap-2">
                  <b className="font-semibold text-ink">{chosen.length} selected</b>
                  <span className="truncate text-[11.5px]">{withEmail} with email · {phoneOnly} WhatsApp only{noContact ? ` · ${noContact} no contact` : ""}</span>
                  <button onClick={() => setSel(new Set())} className="ml-auto grid size-7 shrink-0 place-items-center rounded-full hover:bg-slate-100" aria-label="Clear selection"><X className="size-3.5" /></button>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {canDraft.length > 0 && <Button size="sm" variant="secondary" className="h-7" loading={busy === "draft"} icon={<Sparkles className="size-3.5" />} onClick={() => void draft()} title="AI writes a different message for each business, using its own name, type, area and what it is missing">{needDraft.length ? `1. Write ${canDraft.length} with AI` : `Rewrite ${canDraft.length} with AI`}</Button>}
                  <Button size="sm" className="h-7" disabled={!canSend.length} loading={busy === "send"} icon={<Mail className="size-3.5" />} onClick={() => void approve(canSend.map((l) => l.draft!.id))} title={canSend.length ? "Send each business its own email" : "Write the messages first"}>Send {canSend.length} emails</Button>
                  <Button size="sm" className="h-7 !bg-[#25d366] hover:!bg-[#1faa53]" disabled={!canWa.length} icon={<MessageCircle className="size-3.5" />} onClick={() => setWaQueue(canWa)} title={canWa.length ? "Open each WhatsApp chat with its message ready" : "Write the messages first"}>WhatsApp {canWa.length}</Button>
                  {canResearch.length > 0 && <Button size="sm" variant="ghost" className="h-7" loading={busy === "research"} icon={<FileSearch className="size-3.5" />} onClick={() => void research()}>Research</Button>}
                </span>
                {needDraft.length > 0 && <span className="text-[11.5px]">Step 1: AI writes a different message for each business. Step 2: check them, then send by email, or by WhatsApp for those without email.</span>}
              </span>
            )}
            {chosen.length === 0 && <span className="ml-auto">Fit</span>}
          </div>
          <div className="flex-1 overflow-y-auto">
            {leads.length === 0 && <div className="px-6 py-16 text-center text-[13px] text-muted">{d.loading ? "Loading…" : tab || q ? "Nothing here." : "Press “Find businesses” to add your first vendors."}</div>}
            {leads.map((l) => {
              const on = current === l.id;
              return (
                <div key={l.id} className={cx("flex items-center gap-3 border-b border-line/60 py-2.5 pl-4 pr-3 transition", on ? "bg-blue-50/70 shadow-[inset_3px_0_0_#2563eb]" : "hover:bg-slate-50")}>
                  <input type="checkbox" className="size-4 shrink-0 accent-[#2563eb]" checked={sel.has(l.id)} onChange={() => toggle(l.id)} aria-label={`Select ${l.name}`} />
                  <button onClick={() => setOpen(l.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className={cx("grid size-9 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br text-[11.5px] font-semibold text-white shadow-sm", avatar(l.name), !on && "opacity-80")}>{initials(l.name)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-medium">{l.name}</span>
                        {l.draft?.needs_human ? <AlertTriangle className="size-3.5 shrink-0 text-amber-500" /> : null}
                        {l.research_status === "done" && <FileSearch className="size-3.5 shrink-0 text-emerald-500" />}
                      </span>
                      <span className="block truncate text-[11.5px] text-muted">{l.category} · {l.area}{l.email ? "" : " · no email"}</span>
                      <span className="mt-1 flex flex-wrap gap-1 sm:hidden">
                        <Badge tone={STATUS_TONE[l.status] || "gray"}>{l.status === "onboarded" ? "details in" : l.status.replace(/_/g, " ")}</Badge>
                        {l.track && <OpenBadge t={l.track} />}
                      </span>
                    </span>
                    <span className="hidden shrink-0 items-center gap-1.5 sm:flex">
                      {l.track && <OpenBadge t={l.track} />}
                      <Badge tone={STATUS_TONE[l.status] || "gray"} className="shrink-0">{l.status === "onboarded" ? "details in" : l.status.replace(/_/g, " ")}</Badge>
                    </span>
                    <span className={cx("text-grad w-8 shrink-0 bg-gradient-to-r text-right text-[14px] font-semibold tabular-nums", GRADIENTS[scoreTone(l.score)].text)}>{l.score}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className={cx("page-in hidden min-h-0 overflow-y-auto p-4 lg:block", SURFACE)}>
          {current ? <LeadDrawer key={`${current}-${panelVersion}`} inline id={current} onClose={() => setOpen(null)} onChanged={() => void d.reload()} emailOn={Boolean(cfg?.email)} /> : (
            <div className="grid h-full place-items-center text-center">
              <div><RobotHead state="sleeping" size={90} /><p className="mt-3 font-medium">Pick a vendor</p><p className="text-[13px] text-muted">Their details, research and messages show here.</p></div>
            </div>
          )}
        </div>
      </div>

      {waQueue && <WhatsAppQueue leads={waQueue} onClose={() => { setWaQueue(null); void d.reload(); setPanelVersion((v) => v + 1); }} />}
      {!wide && open && <LeadDrawer key={`${open}-${panelVersion}`} id={open} onClose={() => setOpen(null)} onChanged={() => void d.reload()} emailOn={Boolean(cfg?.email)} />}
    </div>
  );
}

function Pill({ ok, on, off }: { ok: boolean; on: string; off: string }) {
  return <span className={cx("flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12px]", ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800")}>{ok ? <Check className="size-3.5" /> : <AlertTriangle className="size-3.5" />}{ok ? on : off}</span>;
}

/** Who wrote an outgoing message: says plainly when no AI was involved. */
const authorLabel = (a: string) =>
  a === "ai" ? "AI-written message" : a === "ai-reply" ? "AI reply" : a === "rules-reply" ? "Rule-based reply (AI off)" : a === "template" ? "Template message (AI off)" : a.startsWith("admin") ? "You" : "Message";

function LeadDrawer({ id, onClose, onChanged, emailOn, inline }: { id: string; onClose: () => void; onChanged: () => void; emailOn: boolean; inline?: boolean }) {
  const toast = useToast();
  const d = useApi<Detail>(`/api/leads/${id}`);
  const rs = d.data?.research?.status;
  const { reload } = d;
  useEffect(() => {
    if (rs !== "queued" && rs !== "running") return;
    const t = setInterval(() => void reload(), 3000);
    return () => clearInterval(t);
  }, [rs, reload]);
  const [busy, setBusy] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast(done, "ok");
      await d.reload();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy(null);
    }
  };

  const l = d.data?.lead;
  const draft = d.data?.messages.filter((m) => m.direction === "out" && (m.status === "draft" || m.status === "failed")).at(-1);
  const thread = d.data?.messages.filter((m) => m.status === "sent" || m.status === "received") || [];
  const sites = d.data?.links.websites || "";
  const withLink = (t: string) => {
    const s = stripPrices(t).replaceAll("{{SAMPLE_LINK}}", d.data?.links.sample || "");
    return !sites ? s : s.includes("{{WEBSITES}}") ? s.replaceAll("{{WEBSITES}}", sites) : /\/(work|sample-websites)\//.test(s) ? s : `${s}\n\n${sites}`;
  };
  const waNum = d.data?.links.waTo || "";
  const test = d.data?.links.test;

  const openContact = (tab: "email" | "whatsapp") => {
    window.dispatchEvent(new CustomEvent("vibly:contact", { detail: tab }));
    document.getElementById("contact-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const stageName = (s: string) => (s === "onboarded" ? "Details received" : s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " "));
  // This business's own stage (not a list filter): labelled so it can't be mistaken for one.
  const statusSelect = l && (
    <label className="block">
      <span className="mb-1 block text-[10.5px] font-medium uppercase tracking-wider text-muted">Stage of this business</span>
      <Select aria-label={`Stage of ${l.name}`} className="h-8 rounded-[10px] bg-white text-[12.5px] font-medium" value={l.status} disabled={busy === "status"}
        onChange={(e) => { const v = e.target.value; void run("status", () => api(`/api/leads/${id}`, { method: "PATCH", body: { status: v } }), `${l.name} moved to “${stageName(v)}”`); }}>
        {Object.keys(STATUS_TONE).map((s) => <option key={s} value={s}>{stageName(s)}</option>)}
      </Select>
    </label>
  );
  const body = !l || !d.data ? <div className="py-16 text-center text-muted">Loading…</div> : (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[10px] border border-line/80 bg-gradient-to-br from-sky-50/90 to-white p-4">
        <span className="pointer-events-none absolute -right-10 -top-14 size-44 rounded-full bg-sky-300/40 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-3">
          <span className={cx("grid size-11 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br text-[13px] font-semibold text-white shadow-md", avatar(l.name))}>{initials(l.name)}</span>
          <div className="min-w-0 flex-1">
            {inline && <h2 className="truncate text-[18px] font-semibold leading-tight">{l.name}</h2>}
            <p className="truncate text-[12.5px] text-muted">{l.category} · {l.area}</p>
          </div>
          <div className="w-44 shrink-0 max-sm:w-full">{statusSelect}</div>
        </div>
        <div className="relative mt-3 grid grid-cols-3 gap-2">
          {([
            ["Fit score", l.score, scoreTone(l.score), "/100"],
            ["Google rating", l.rating ?? "–", "amber", l.rating != null ? `${l.reviews} reviews` : "no rating"],
            ["Opportunity", d.data.research?.report?.score ?? "–", "violet", d.data.research?.report ? "/100" : "not researched"],
          ] as [string, React.ReactNode, Tone, string][]).map(([k, v, t, sub]) => (
            <div key={k} className="rounded-[10px] bg-white/85 px-3 py-2 ring-1 ring-line/70">
              <p className="text-[11px] text-muted">{k}</p>
              <p className="flex items-baseline gap-1"><span className={cx("text-grad bg-gradient-to-r text-[20px] font-light leading-tight tabular-nums", GRADIENTS[t].text)}>{v}</span>{k === "Google rating" && l.rating != null && <Star className="size-3 fill-amber-400 text-amber-400" />}<span className="hidden truncate text-[10.5px] text-muted sm:inline">{sub}</span></p>
            </div>
          ))}
        </div>
        <div className="relative mt-3 flex flex-wrap gap-2">
          <button onClick={() => openContact("email")} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-blue-600 px-3.5 text-[12.5px] font-medium text-white shadow-sm hover:bg-blue-700"><Mail className="size-3.5" />Send email{!l.email && <span className="font-normal text-white/75">(no email)</span>}</button>
          <button onClick={() => openContact("whatsapp")} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[#25d366] px-3.5 text-[12.5px] font-medium text-white shadow-sm hover:bg-[#1faa53]"><MessageCircle className="size-3.5" />Send WhatsApp{!waNum && <span className="font-normal text-white/75">(no phone)</span>}</button>
        </div>
      </div>
      {l.demo ? <p className="rounded-[10px] bg-amber-50 px-3 py-2 text-[12px] text-amber-900">Sample business for testing. Nothing is really sent.</p> : null}

      <div className="grid gap-x-4 gap-y-2 rounded-[10px] border border-line/70 bg-slate-50/70 p-3.5 text-[13px] sm:grid-cols-2">
        <p className="flex min-w-0 gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" /><span className="truncate" title={l.address || l.area}>{l.address || l.area}</span></p>
        <p className="flex gap-2"><Phone className="mt-0.5 size-4 shrink-0 text-muted" />{l.phone ? <a href={`tel:${l.phone}`} className="hover:underline">{l.phone}</a> : <span className="text-muted">No phone</span>}</p>
        <div className="flex min-w-0 gap-2"><Mail className="mt-2 size-4 shrink-0 text-muted" /><EmailEdit initial={l.email} onSave={(email) => void run("email", () => api(`/api/leads/${id}`, { method: "PATCH", body: { email } }), "Email saved")} /></div>
        <p className="flex min-w-0 gap-2"><Globe className="mt-0.5 size-4 shrink-0 text-muted" />{l.website ? <a href={l.website} target="_blank" rel="noreferrer" className="truncate hover:underline">{l.website}</a> : <span className="text-muted">No website</span>}</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <a href={d.data.links.sample} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-[10px] border border-line px-3 py-1 text-[12px] font-medium hover:border-blue-300 hover:text-blue-700">Sample page<ExternalLink className="size-3" /></a>
        <a href={d.data.links.join} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-[10px] border border-line px-3 py-1 text-[12px] font-medium hover:border-blue-300 hover:text-blue-700">Details form<ExternalLink className="size-3" /></a>
        {l.maps_url && <a href={l.maps_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-[10px] border border-line px-3 py-1 text-[12px] font-medium hover:border-blue-300 hover:text-blue-700">Google Maps<ExternalLink className="size-3" /></a>}
        {l.gaps.map((g) => <span key={g} className="rounded-[10px] bg-amber-50 px-2.5 py-1 text-[11.5px] text-amber-800">{g}</span>)}
      </div>
      <ContactPanel key={`${draft?.id || "none"}-${draft?.body.length ?? 0}`} id={id} lead={l} draft={draft} withLink={withLink} waTo={waNum} test={test} onDone={() => { void d.reload(); onChanged(); }} />
      <NotesEdit initial={l.notes} onSave={(notes) => void run("notes", () => api(`/api/leads/${id}`, { method: "PATCH", body: { notes } }))} />
            <ResearchPanel research={d.data.research} busy={busy === "research"} onRun={() => void run("research", () => api("/api/research", { body: { ids: [id] } }), "Research started")} />
            {/* Conversation */}
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Conversation</p>
              {thread.length === 0 ? <p className="rounded-[10px] bg-panel-2 p-4 text-sm text-muted">Nothing sent yet.</p> : (
                <div className="space-y-2">
                  {thread.map((m) => (
                    <div key={m.id} className={cx("max-w-[88%] rounded-[10px] px-4 py-3 text-sm", m.direction === "in" ? "bg-panel-2" : "ml-auto bg-brand text-white")}>
                      <p className={cx("mb-1 text-[11px]", m.direction === "in" ? "text-muted" : "text-white/55")}>
                        {m.direction === "in" ? (m.author === "logged" ? "They said (logged by you)" : "They replied") : authorLabel(m.author)} · {timeAgo(m.created_at)}{m.external_id === "simulated" ? " · simulated in an old version, never delivered" : m.external_id === "manual" ? " · sent by you" : ""}
                      </p>
                      <p className="whitespace-pre-wrap leading-relaxed">{m.direction === "out" ? withLink(m.body) : m.body}</p>
                      {m.direction === "out" && m.channel === "email" && m.status === "sent" && (
                        <p className="mt-2 text-[11px] text-white/70">
                          {(m.open_count || 0) > 0 ? `👁 Opened ${m.open_count}× · first ${timeAgo(m.opened_at || "")}${m.last_opened_at && m.last_opened_at !== m.opened_at ? ` · last ${timeAgo(m.last_opened_at)}` : ""}` : "Not opened yet"}
                          {(m.click_count || 0) > 0 ? ` · 🔗 clicked ${m.click_count}× (${timeAgo(m.clicked_at || "")})` : ""}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Log a reply */}
            <div className="rounded-[10px] border border-line p-4">
              <p className="text-sm font-medium">Did they reply by phone, WhatsApp or email?</p>
              <p className="text-xs text-muted">Paste what they said. The AI decides what it means and replies (or asks you if unsure).</p>
              <Textarea className="mt-2 min-h-[70px]" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="e.g. Yes interested, how much does it cost?" />
              <Button size="sm" className="mt-2" variant="dark" loading={busy === "reply"} disabled={!reply.trim()} icon={<Sparkles className="size-3.5" />}
                onClick={() => void run("reply", () => api<{ decision: { intent: string } }>(`/api/leads/${id}`, { body: { action: "log_reply", text: reply } }).then((r) => { setReply(""); toast(`AI read it as: ${r.decision.intent.replace(/_/g, " ")}`, "info"); }))}>Let AI handle it</Button>
            </div>

            {d.data.details && <VendorDetails details={d.data.details} name={l.name} />}
    </div>
  );
  if (inline) return body;
  return <Modal open onClose={onClose} title={l?.name || "Loading…"} wide>{body}</Modal>;
}

function Claim({ status }: { status: Status }) {
  return status === "verified"
    ? <span className="shrink-0 rounded-[10px] bg-emerald-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-800">verified</span>
    : <span className="shrink-0 rounded-[10px] bg-amber-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-800">assumption</span>;
}

/** Business Research Agent output: opportunity report with verified vs assumed claims and sources. */
function ResearchPanel({ research, busy, onRun }: { research: Research; busy: boolean; onRun: () => void }) {
  const pending = research && ["queued", "running"].includes(research.status);
  const r = research?.report;
  const head = (
    <div className="flex flex-wrap items-center gap-2">
      <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted"><FileSearch className="size-3.5" />Research report</p>
      {research?.finished_at && <span className="text-xs text-muted">{timeAgo(research.finished_at)} · {research.engine === "ai" || research.engine === "claude" ? "AI analysis" : "rule-based"}</span>}
      <Button size="sm" variant="secondary" className="ml-auto" loading={busy || Boolean(pending)} onClick={onRun}>{pending ? (research!.status === "running" ? "Researching…" : "Queued…") : research ? "Run again" : "Research this business"}</Button>
    </div>
  );
  if (!research || !r) {
    return (
      <div className="rounded-[10px] border border-line p-4">
        {head}
        <p className="mt-2 text-sm text-muted">{research?.status === "failed" ? `Research failed: ${research.error}` : pending ? "Reading their public listing and website…" : "Reads their listing and own website (robots.txt respected) and writes an opportunity report. Nothing is sent to the business."}</p>
      </div>
    );
  }
  return (
    <div className="space-y-4 rounded-[10px] border border-line/80 bg-gradient-to-br from-emerald-50/60 via-white to-white p-4">
      {head}
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-32"><div className="h-1.5 overflow-hidden rounded-[10px] bg-white ring-1 ring-line/70"><div className="h-full rounded-[10px] bg-gradient-to-r from-violet-500 to-fuchsia-300" style={{ width: `${r.score}%` }} /></div><p className="mt-1 text-xs text-muted">Opportunity {r.score}/100</p></div>
        <Badge tone={r.confidence === "high" ? "green" : r.confidence === "medium" ? "blue" : "amber"}>{r.confidence} confidence</Badge>
        <span className="text-xs text-muted">{r.confidence_reason}</span>
      </div>
      <p className="text-sm leading-relaxed">{r.overview}</p>
      {r.products_services.length > 0 && <p className="text-sm"><span className="text-muted">Products / services: </span>{r.products_services.join(", ")}</p>}

      <Section title="Facts">
        {r.facts.map((f, i) => <Row key={i} status={f.status} text={f.statement} source={f.source} />)}
      </Section>
      <Section title="Marketing presence">
        {r.marketing_presence.map((m, i) => <Row key={i} status={m.status} text={<><span className="font-medium">{m.channel}: </span>{m.observation}</>} source={m.source} />)}
      </Section>
      <Section title="Gaps">
        {r.gaps.map((g, i) => <Row key={i} status={g.status} text={<><span className="font-medium">{g.gap}. </span><span className="text-muted">{g.why}</span></>} source={g.source} />)}
      </Section>
      <Section title="Recommended services">
        {r.recommended_services.map((s, i) => <li key={i} className="text-sm"><span className="font-medium">{s.service}</span> <span className="text-muted">· {s.reason}</span></li>)}
      </Section>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-[10px] bg-panel-2 p-3 text-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Campaign idea{r.campaign_idea.occasion ? ` · ${r.campaign_idea.occasion}` : ""}</p>
          <p className="mt-1 font-medium">{r.campaign_idea.title}</p>
          <p className="mt-0.5 text-muted">{r.campaign_idea.description}</p>
        </div>
        <div className="rounded-[10px] bg-panel-2 p-3 text-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">First sample · {r.first_sample.type}</p>
          <p className="mt-1 font-medium">“{r.first_sample.headline}”</p>
          <p className="mt-0.5 text-muted">{r.first_sample.concept}</p>
        </div>
      </div>
      <Section title="Sources">
        {research.sources.map((s, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-[10px] bg-panel-2 px-2 py-0.5">{s.kind === "social_link" ? "link only, not read" : s.kind}</span>
            <span className="font-medium">{s.label}</span>
            {s.url && <a href={s.url} target="_blank" rel="noreferrer" className="max-w-[260px] truncate text-muted hover:underline">{s.url}</a>}
            {s.fetchedAt && <span className="text-muted">read {new Date(s.fetchedAt).toLocaleString()}</span>}
          </li>
        ))}
      </Section>
    </div>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted">{title}</p><ul className="space-y-1.5">{children}</ul></div>;
}
function Row({ status, text, source }: { status: Status; text: React.ReactNode; source: string }) {
  return <li className="flex items-start gap-2 text-sm"><Claim status={status} /><span className="min-w-0">{text}{source && <span className="text-xs text-muted"> · {source}</span>}</span></li>;
}

function VendorDetails({ details, name }: { details: NonNullable<Detail["details"]>; name: string }) {
  const rows: [string, unknown][] = [
    ["Business", details.businessName], ["Owner", details.ownerName], ["Phone", details.phone], ["WhatsApp", details.whatsapp], ["Email", details.email],
    ["Type", details.industry], ["Area", details.location], ["Address", details.address], ["Language", details.language], ["Customers", details.audience],
    ["Offer", details.offer], ["Hours", details.hours], ["Special", details.special], ["Wants", Array.isArray(details.wants) ? details.wants.join(", ") : ""], ["About", details.description],
  ];
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(details, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-details.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="rounded-[10px] border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
      <div className="mb-3 flex items-center gap-2">
        <UserCheck className="size-4 text-emerald-700" /><p className="font-medium">Details they shared</p>
        <Button size="sm" variant="secondary" className="ml-auto" onClick={download}>Download</Button>
      </div>
      <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[110px_1fr]">
        {rows.filter(([, v]) => typeof v === "string" && v).map(([k, v]) => <Fragment key={k}><dt className="text-muted">{k}</dt><dd className="whitespace-pre-wrap">{String(v)}</dd></Fragment>)}
      </dl>
      {details.products && details.products.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">Products</p>
          <ul className="space-y-1 text-sm">{details.products.map((p, i) => <li key={i}><span className="font-medium">{p.name}</span>{p.price && ` · ${p.price}`}{p.description && <span className="text-muted"> · {p.description}</span>}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function EmailEdit({ initial, onSave }: { initial: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return <div className="flex min-w-0 flex-1 gap-2"><Input className="h-8" value={v} onChange={(e) => setV(e.target.value)} placeholder="No public email: add one" />{v !== initial && <Button size="sm" onClick={() => onSave(v)}>Save</Button>}</div>;
}
function NotesEdit({ initial, onSave }: { initial: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return <Textarea value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== initial && onSave(v)} className="min-h-[44px]" placeholder="Notes: visited the shop, owner is Ravi…" />;
}

/**
 * Contact card in the vendor panel: write or let AI write a message for this one business, then
 * send it by email, or open WhatsApp with it typed in. Pressing Send is the approval.
 */
function ContactPanel({ id, lead, draft, withLink, waTo, test, onDone }: {
  id: string; lead: LeadRow; draft: Msg | undefined; withLink: (t: string) => string; waTo: string;
  test: { email: string; phone: string } | null | undefined; onDone: () => void;
}) {
  const toast = useToast();
  const [tab, setTab] = useState<"email" | "whatsapp">(lead.email || !waTo ? "email" : "whatsapp");
  const [subject, setSubject] = useState(draft?.subject || "");
  const [body, setBody] = useState(draft ? withLink(draft.body) : "");
  const [busy, setBusy] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); } catch (e) { toast(e instanceof Error ? e.message : "Something went wrong", "error"); } finally { setBusy(null); }
  };
  const write = () => act("write", async () => {
    const r = await api<{ draft: { subject: string; body: string } | null }>(`/api/leads/${id}`, { body: { action: "write" } });
    if (r.draft) { setSubject(r.draft.subject); setBody(r.draft.body); }
    toast(`AI wrote a message for ${lead.name}. Check it, then send.`, "ok");
    onDone();
  });
  const sendEmail = () => act("email", async () => {
    const r = await api<{ note: string; sent: boolean }>(`/api/leads/${id}`, { body: { action: "send_email", subject, body } });
    toast(r.note, r.sent ? "ok" : "info");
    onDone();
  });
  const markWa = () => act("wa", async () => {
    await api(`/api/leads/${id}`, { body: { action: "whatsapp_sent", body } });
    toast("Recorded as sent on WhatsApp", "ok");
    onDone();
  });
  const discard = () => draft && act("discard", async () => {
    await api(`/api/leads/messages/${draft.id}`, { method: "DELETE" });
    setSubject(""); setBody("");
    onDone();
  });
  useEffect(() => {
    const on = (e: Event) => setTab((e as CustomEvent<"email" | "whatsapp">).detail);
    window.addEventListener("vibly:contact", on);
    return () => window.removeEventListener("vibly:contact", on);
  }, []);
  const waUrl = waTo && body ? `https://wa.me/${waTo}?text=${encodeURIComponent(body.replace(/\*\*(.+?)\*\*/g, "*$1*"))}` : "";
  const tabBtn = (k: "email" | "whatsapp", label: string, icon: React.ReactNode, ok: boolean) => (
    <button onClick={() => setTab(k)} className={cx("flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] font-medium transition", tab === k ? (k === "email" ? "bg-blue-600 text-white" : "bg-[#25d366] text-white") : "text-ink/70 hover:bg-slate-100")}>
      {icon}{label}{!ok && <span className={cx("text-[10.5px] font-normal", tab === k ? "text-white/80" : "text-muted")}>(none)</span>}
    </button>
  );
  return (
    <div id="contact-card" className="scroll-mt-2 rounded-[10px] border border-blue-100 bg-gradient-to-br from-blue-50/70 to-white p-4 shadow-[0_10px_30px_-22px_rgba(37,99,235,0.6)]">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-[14px] font-semibold">Contact {lead.name}</p>
        <div className="flex gap-1 rounded-[12px] bg-white p-1 ring-1 ring-line/70">
          {tabBtn("email", "Email", <Mail className="size-3.5" />, Boolean(lead.email))}
          {tabBtn("whatsapp", "WhatsApp", <MessageCircle className="size-3.5" />, Boolean(waTo))}
        </div>
      </div>
      {draft?.needs_human ? <p className="mb-3 flex items-start gap-2 rounded-[10px] bg-amber-50 px-3 py-2 text-[12px] text-amber-900"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />AI needs your help: {draft.error || "please check this message"}</p> : null}
      {!draft && !body && <p className="mb-3 text-[12px] text-muted">Press <b>Write with AI</b> for a message made for this business (its name, type, area and what it is missing), or type your own.</p>}

      {tab === "email" ? (
        <div className="space-y-2">
          <p className="text-[12px] text-muted">To: {lead.email ? <b className="font-medium text-ink">{lead.email}</b> : <span className="text-amber-700">no email address. Add one in the email field above, or use WhatsApp.</span>}</p>
          <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <Textarea placeholder="Write your email…" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[220px]" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" loading={busy === "write"} icon={<Sparkles className="size-3.5" />} onClick={() => void write()}>{body ? "Rewrite with AI" : "Write with AI"}</Button>
            <Button size="sm" disabled={!lead.email || !subject.trim() || !body.trim()} loading={busy === "email"} icon={<Send className="size-3.5" />} onClick={() => void sendEmail()}>Send email</Button>
            {draft && <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} loading={busy === "discard"} onClick={() => void discard()}>Discard</Button>}
          </div>
          <p className="text-[11.5px] text-muted">Sent from your Vibly email with an unsubscribe line. {test ? <span className="text-amber-700">Test mode: goes to {test.email || "(no test email set)"}, not this business.</span> : ""}</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[12px] text-muted">To: {waTo ? <b className="font-medium text-ink">+{waTo}</b> : <span className="text-amber-700">no phone number for this business.</span>}{test && waTo ? <span className="text-amber-700"> (test number, not this business)</span> : ""}</p>
          <Textarea placeholder="Write your WhatsApp message…" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[200px]" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" loading={busy === "write"} icon={<Sparkles className="size-3.5" />} onClick={() => void write()}>{body ? "Rewrite with AI" : "Write with AI"}</Button>
            {waUrl ? <a href={waUrl} target="_blank" rel="noreferrer" onClick={() => setOpened(true)} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[#25d366] px-3.5 text-xs font-medium text-white hover:bg-[#1faa53]"><MessageCircle className="size-3.5" />Open in WhatsApp</a>
              : <Button size="sm" disabled icon={<MessageCircle className="size-3.5" />}>Open in WhatsApp</Button>}
            <Button size="sm" variant={opened ? "primary" : "secondary"} disabled={!body.trim()} loading={busy === "wa"} icon={<Check className="size-3.5" />} onClick={() => void markWa()}>I sent it</Button>
            {draft && <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} loading={busy === "discard"} onClick={() => void discard()}>Discard</Button>}
          </div>
          <p className="text-[11.5px] text-muted">WhatsApp opens on your phone or WhatsApp Web with this message typed. Press Send there, then <b>I sent it</b> here. (Free WhatsApp can&apos;t send to new contacts automatically.)</p>
        </div>
      )}
    </div>
  );
}

/** Sends many WhatsApp messages one by one: each chat opens with that business's own message. */
function WhatsAppQueue({ leads, onClose }: { leads: LeadRow[]; onClose: () => void }) {
  const toast = useToast();
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const mark = async (l: LeadRow) => {
    setBusy(l.id);
    try {
      await api(`/api/leads/${l.id}`, { body: { action: "whatsapp_sent", body: l.waText } });
      setDone((s) => new Set(s).add(l.id));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't record it", "error");
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal open onClose={onClose} title={`WhatsApp ${leads.length} businesses`} wide>
      <p className="mb-3 rounded-[10px] bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-900">
        Each business gets its own message, written for it by the AI. Press <b>Open</b>, then <b>Send</b> in WhatsApp, then <b>Sent</b> here. Free WhatsApp can&apos;t message new contacts automatically, so you send each one yourself.
      </p>
      <p className="mb-2 text-[12px] text-muted">{done.size} of {leads.length} sent</p>
      <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
        {leads.map((l, i) => (
          <div key={l.id} className={cx("rounded-[10px] border p-3", done.has(l.id) ? "border-emerald-200 bg-emerald-50/60" : "border-line")}>
            <div className="flex items-center gap-2">
              <span className="w-5 text-[12px] text-muted">{i + 1}.</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium">{l.name}</span><span className="block truncate text-[11.5px] text-muted">+{l.wa} · {l.category}</span></span>
              {done.has(l.id) ? <span className="flex items-center gap-1 text-[12px] font-medium text-emerald-700"><Check className="size-3.5" />Sent</span> : <>
                <a href={`https://wa.me/${l.wa}?text=${encodeURIComponent(l.waText)}`} target="_blank" rel="noreferrer" onClick={() => setOpened((s) => new Set(s).add(l.id))} className="inline-flex h-7 items-center gap-1 rounded-[10px] bg-[#25d366] px-3 text-[12px] font-medium text-white"><MessageCircle className="size-3.5" />Open</a>
                <Button size="sm" className="h-7" variant={opened.has(l.id) ? "primary" : "secondary"} loading={busy === l.id} icon={<Check className="size-3.5" />} onClick={() => void mark(l)}>Sent</Button>
              </>}
            </div>
            <p className="mt-1.5 line-clamp-2 pl-7 text-[12px] text-muted">{l.waText}</p>
          </div>
        ))}
      </div>
    </Modal>
  );
}

/** Did they open our email? Shown on each business that we emailed. */
function OpenBadge({ t }: { t: Track }) {
  if (t.clicks > 0) return <span className="shrink-0" title={`Clicked a link ${t.clicks}× · opened ${t.opens}×`}><Badge tone="green">clicked</Badge></span>;
  if (t.opens > 0) return <span className="shrink-0" title={`Opened ${t.opens}× · last ${timeAgo(t.lastOpenedAt || t.openedAt || "")}`}><Badge tone="blue">opened {t.opens}×</Badge></span>;
  return <span className="shrink-0" title={`Emailed ${t.sent}× · last sent ${timeAgo(t.sentAt || "")}`}><Badge tone="gray">not opened</Badge></span>;
}
