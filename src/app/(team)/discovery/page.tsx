"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Ban, Check, ListChecks, MapPin, Pause, Play, Plus, Radar, Search, SlidersHorizontal, UserPlus } from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { Badge, Button, Field, Input, PageHeader, Popover, SURFACE, Select, cx, useToast } from "@/components/ui";
import { StatCard, StatRow } from "@/components/kpi";

type Job = {
  id: string; name: string; location: string; categories: string[]; keywords: string; per_category: number; status: string;
  filters: { website: string; social: string; minRating: number | null; minReviews: number | null; maxReviews: number | null };
  cursor: { cat: number; taken: number }; found: number; added: number; skipped: number; filtered: number; error: string | null;
  created_at: string; started_at: string | null; finished_at: string | null; updated_at: string;
};
type Data = { jobs: Job[]; categories: string[]; live: boolean; source?: string; sourceLabel?: string };

const TONE: Record<string, "gray" | "blue" | "amber" | "green" | "red"> = { draft: "gray", running: "blue", paused: "amber", completed: "green", failed: "red", cancelled: "gray" };
const EMPTY = { name: "", country: "India", state: "", city: "", keywords: "", perCategory: "20", website: "any", social: "any", minRating: "", minReviews: "", maxReviews: "" };

/** AI Business Discovery Engine: saved, pausable search jobs. Discovery never contacts anyone. */
export default function DiscoveryPage() {
  const toast = useToast();
  const d = useApi<Data>("/api/discovery");
  const [f, setF] = useState(EMPTY);
  const [cats, setCats] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const running = d.data?.jobs.some((j) => j.status === "running");
  const { reload } = d;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void reload(), 2500);
    return () => clearInterval(t);
  }, [running, reload]);

  const toggleCat = (c: string) => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));
  const addCustom = () => {
    const c = custom.trim();
    if (c && !cats.includes(c)) setCats([...cats, c]);
    setCustom("");
  };

  const create = async (start: boolean) => {
    setBusy(start ? "start" : "save");
    try {
      await api("/api/discovery", {
        body: {
          name: f.name, country: f.country, state: f.state, city: f.city, keywords: f.keywords, categories: cats, perCategory: Number(f.perCategory), start,
          filters: { website: f.website, social: f.social, minRating: f.minRating, minReviews: f.minReviews, maxReviews: f.maxReviews },
        },
      });
      toast(start ? "Discovery started. Businesses appear in Vendors as they're found." : "Job saved as draft", "ok");
      setF(EMPTY);
      setCats([]);
      void d.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't create job", "error");
    } finally {
      setBusy(null);
    }
  };
  const act = async (id: string, action: string) => {
    setBusy(id + action);
    try {
      await api(`/api/discovery/${id}`, { body: { action } });
      void d.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't update job", "error");
    } finally {
      setBusy(null);
    }
  };

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const jobs = d.data?.jobs || [];
  const activeFilters = [f.website !== "any", f.social !== "any", f.minRating, f.minReviews, f.maxReviews, f.perCategory !== "20", f.name].filter(Boolean).length;
  const sum = (k: "found" | "added" | "skipped" | "filtered") => jobs.reduce((a, j) => a + j[k], 0);

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-32px)]">
      <PageHeader title="Discovery" subtitle="Find businesses by area and category. Nothing is sent: results land in Vendors for review." icon={<Radar className="size-5" />}
        actions={d.data && (d.data.live
          ? <a href={d.data.source === "osm" ? "https://www.openstreetmap.org/copyright" : undefined} target="_blank" rel="noreferrer" className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12px] font-medium text-emerald-800">{d.data.source === "osm" ? "Data © OpenStreetMap contributors" : d.data.sourceLabel || "Live data"}</a>
          : <span className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-1.5 text-[12px] font-medium text-amber-800" title="DISCOVERY_SOURCE=demo is set">Sample data</span>)} />

      <StatRow>
        <StatCard icon={<Radar />} label="Discovery jobs" value={jobs.length} tone="blue" sub={`${jobs.filter((j) => j.status === "running").length} running`} />
        <StatCard icon={<Search />} label="Businesses found" value={sum("found")} tone="violet" sub="all jobs" />
        <StatCard icon={<UserPlus />} label="Added to Vendors" value={sum("added")} tone="green" href="/leads" pct={sum("found") ? (sum("added") / sum("found")) * 100 : 0} />
        <StatCard icon={<Ban />} label="Skipped or filtered" value={sum("skipped") + sum("filtered")} tone="amber" sub="duplicates, filters" />
      </StatRow>

      {/* Slim search toolbar */}
      <div className={cx("page-in p-3", SURFACE)}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[260px] flex-[2] items-center gap-1 rounded-[10px] border border-line bg-slate-50/60 pl-3 focus-within:border-blue-300 focus-within:bg-white">
            <MapPin className="size-4 shrink-0 text-muted" />
            <input className="h-9 w-full min-w-0 bg-transparent text-[13px] outline-none" placeholder="City / area" value={f.city} onChange={set("city")} />
            <input className="h-9 w-28 min-w-0 border-l border-line bg-transparent px-2 text-[13px] outline-none" placeholder="State" value={f.state} onChange={set("state")} />
            <input className="h-9 w-24 min-w-0 border-l border-line bg-transparent px-2 text-[13px] outline-none" placeholder="Country" value={f.country} onChange={set("country")} />
          </div>
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-[10px] border border-line bg-slate-50/60 px-3 focus-within:border-blue-300 focus-within:bg-white">
            <Search className="size-4 shrink-0 text-muted" />
            <input className="h-9 w-full min-w-0 bg-transparent text-[13px] outline-none" placeholder="Keywords (optional)" value={f.keywords} onChange={set("keywords")} />
          </div>
          <Popover width={340} trigger={(o) => (
            <button type="button" className={cx("flex h-9 items-center gap-2 rounded-[10px] border px-3 text-[13px] transition", o || activeFilters ? "border-blue-300 bg-blue-50 text-blue-700" : "border-line bg-white text-ink/80 hover:border-slate-300")}>
              <SlidersHorizontal className="size-4" />Filters{activeFilters > 0 && <span className="grid size-5 place-items-center rounded-full bg-blue-600 text-[10.5px] text-white">{activeFilters}</span>}
            </button>
          )}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Website"><Select value={f.website} onChange={set("website")}><option value="any">Any</option><option value="has">Has a website</option><option value="none">No website</option></Select></Field>
              <Field label="Social media"><Select value={f.social} onChange={set("social")}><option value="any">Any</option><option value="has">Has social links</option><option value="none">No social links</option></Select></Field>
              <Field label="Min rating"><Input type="number" step="0.1" min="0" max="5" value={f.minRating} onChange={set("minRating")} placeholder="Any" /></Field>
              <Field label="Per category"><Select value={f.perCategory} onChange={set("perCategory")}>{["10", "20", "40", "60", "100", "200", "500"].map((n) => <option key={n} value={n}>{n === "500" ? "All (up to 500)" : `${n} results`}</option>)}</Select></Field>
              <Field label="Min reviews"><Input type="number" min="0" value={f.minReviews} onChange={set("minReviews")} placeholder="Any" /></Field>
              <Field label="Max reviews"><Input type="number" min="0" value={f.maxReviews} onChange={set("maxReviews")} placeholder="Any" /></Field>
              <Field label="Job name (optional)" className="col-span-2"><Input value={f.name} onChange={set("name")} placeholder="Auto-named from categories and area" /></Field>
            </div>
            <button type="button" onClick={() => setF({ ...EMPTY, city: f.city, state: f.state, country: f.country, keywords: f.keywords })} className="mt-3 text-[12px] text-muted hover:text-ink">Reset filters</button>
          </Popover>
          <Button variant="secondary" loading={busy === "save"} onClick={() => void create(false)}>Save draft</Button>
          <Button variant="dark" loading={busy === "start"} icon={<Play className="size-4" />} onClick={() => void create(true)}>Start</Button>
        </div>
        {/* Categories: one scrolling row */}
        <div className="no-scrollbar fade-x mt-2.5 flex items-center gap-1.5 overflow-x-auto">
          <span className="shrink-0 pr-1 text-[12px] text-muted">Categories{cats.length > 0 && <b className="ml-1 font-semibold text-blue-700">{cats.length}</b>}</span>
          {[...(d.data?.categories || []), ...cats.filter((c) => !d.data?.categories.includes(c))].map((c) => (
            <button key={c} type="button" onClick={() => toggleCat(c)} className={cx("flex shrink-0 items-center gap-1 rounded-[10px] border px-3 py-1 text-[12px] transition", cats.includes(c) ? "border-blue-600 bg-blue-600 text-white" : "border-line bg-white text-ink/70 hover:border-slate-300")}>
              {cats.includes(c) && <Check className="size-3" />}{c}
            </button>
          ))}
          <span className="flex shrink-0 items-center rounded-[10px] border border-dashed border-line pl-3">
            <input className="h-7 w-28 bg-transparent text-[12px] outline-none" placeholder="Other category" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }} />
            <button type="button" onClick={addCustom} className="grid size-7 place-items-center rounded-full text-muted hover:text-ink" aria-label="Add category"><Plus className="size-3.5" /></button>
          </span>
        </div>
      </div>

      {/* Jobs: fills the rest of the screen and scrolls inside */}
      <div className={cx("page-in flex min-h-[320px] flex-1 flex-col overflow-hidden", SURFACE)}>
        <div className="grid grid-cols-[minmax(0,2.2fr)_110px_minmax(0,1.4fr)_150px_auto] items-center gap-4 border-b border-line bg-slate-50/70 px-5 py-2.5 text-[11.5px] font-medium uppercase tracking-wide text-muted max-md:hidden">
          <span>Job</span><span>Status</span><span>Progress</span><span>Results</span><span className="w-[150px] text-right">Actions</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          {d.data && jobs.length === 0 && (
            <div className="grid h-full place-items-center p-10 text-center">
              <div><Radar className="mx-auto size-8 text-muted/50" /><p className="mt-2 font-medium">No discovery jobs yet</p><p className="text-[13px] text-muted">Type an area above, pick categories and press Start.</p></div>
            </div>
          )}
          {jobs.map((j) => {
            const total = j.categories.length;
            const pct = j.status === "completed" ? 100 : total ? Math.round(((j.cursor.cat + Math.min(1, j.cursor.taken / j.per_category)) / total) * 100) : 0;
            const extra = [
              j.filters.website !== "any" && `${j.filters.website === "has" ? "with" : "without"} website`,
              j.filters.social !== "any" && `${j.filters.social === "has" ? "with" : "without"} social`,
              j.filters.minRating != null && `${j.filters.minRating}★+`,
              j.filters.minReviews != null && `≥${j.filters.minReviews} reviews`,
              j.filters.maxReviews != null && `≤${j.filters.maxReviews} reviews`,
            ].filter(Boolean).join(" · ");
            return (
              <div key={j.id} className="grid items-center gap-x-4 gap-y-2 border-b border-line/70 px-5 py-3 transition hover:bg-slate-50/60 md:grid-cols-[minmax(0,2.2fr)_110px_minmax(0,1.4fr)_150px_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cx("grid size-9 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br text-white shadow-md", j.status === "running" ? "from-sky-400 to-blue-600 shadow-blue-500/30" : j.status === "failed" ? "from-rose-400 to-orange-400 shadow-rose-500/30" : j.status === "completed" ? "from-emerald-400 to-teal-500 shadow-emerald-500/30" : "from-slate-300 to-slate-400 shadow-slate-400/30")}><MapPin className="size-4" /></span>
                  <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium">{j.name}</p>
                  <p className="truncate text-[12px] text-muted" title={j.categories.join(", ")}>{j.location} · {j.categories.join(", ")}{j.keywords ? ` · “${j.keywords}”` : ""}{extra ? ` · ${extra}` : ""}</p>
                  {j.error && <p className="truncate text-[11.5px] text-red-600">{j.error}</p>}
                  </div>
                </div>
                <div><Badge tone={TONE[j.status] || "gray"}>{j.status === "running" && <span className="size-1.5 animate-pulse rounded-full bg-current" />}{j.status}</Badge></div>
                <div className="min-w-0">
                  <div className="h-1.5 overflow-hidden rounded-[10px] bg-slate-100"><div className={cx("h-full rounded-[10px] bg-gradient-to-r transition-all", j.status === "running" ? "from-sky-400 to-blue-600" : "from-emerald-400 to-teal-400")} style={{ width: `${pct}%` }} /></div>
                  <p className="mt-1 truncate text-[11.5px] text-muted">{pct}%{j.status === "running" && total > 0 ? ` · searching ${j.categories[Math.min(j.cursor.cat, total - 1)]}` : ""} · {j.finished_at ? `finished ${timeAgo(j.finished_at)}` : j.started_at ? `started ${timeAgo(j.started_at)}` : `created ${timeAgo(j.created_at)}`}</p>
                </div>
                <div className="flex gap-3 text-[12px] text-muted">
                  <span><b className="text-grad bg-gradient-to-r from-violet-600 to-fuchsia-400 text-[15px] font-semibold">{j.found}</b> found</span>
                  <span><b className="text-grad bg-gradient-to-r from-emerald-500 to-teal-400 text-[15px] font-semibold">{j.added}</b> added</span>
                </div>
                <div className="flex w-full justify-end gap-1.5 md:w-[150px]">
                  {["draft", "paused", "failed"].includes(j.status) && <Button size="sm" variant="dark" loading={busy === j.id + (j.status === "draft" ? "start" : "resume")} icon={<Play className="size-3.5" />} onClick={() => void act(j.id, j.status === "draft" ? "start" : "resume")}>{j.status === "draft" ? "Start" : "Resume"}</Button>}
                  {j.status === "running" && <Button size="sm" variant="secondary" loading={busy === j.id + "pause"} icon={<Pause className="size-3.5" />} onClick={() => void act(j.id, "pause")}>Pause</Button>}
                  {j.added > 0 && <Link href={`/leads?job=${j.id}`} title={`Review ${j.added} businesses`} className="grid size-8 place-items-center rounded-full border border-line text-ink/70 hover:border-blue-300 hover:text-blue-700" aria-label="Review businesses"><ListChecks className="size-4" /></Link>}
                  {!["completed", "cancelled"].includes(j.status) && <button title="Cancel job" disabled={busy === j.id + "cancel"} onClick={() => void act(j.id, "cancel")} className="grid size-8 place-items-center rounded-full border border-line text-ink/60 hover:border-rose-200 hover:text-rose-600 disabled:opacity-40" aria-label="Cancel job"><Ban className="size-4" /></button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
