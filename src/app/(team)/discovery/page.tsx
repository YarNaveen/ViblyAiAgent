"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Ban, Check, CheckCircle2, ListChecks, Loader2, MapPin, Pause, Pencil, Play, Plus, Radar, RotateCcw, Search, SlidersHorizontal, Trash2, UserPlus } from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { Badge, Button, Field, Input, Modal, PageHeader, Popover, SURFACE, Select, cx, useToast } from "@/components/ui";
import { StatCard, StatRow } from "@/components/kpi";
import { localPlaces, parsePhoton, photonUrl, type Place } from "@/lib/places-core";
import { COUNTRIES, STATES, countryCode } from "@/lib/geo";

type Job = {
  id: string; name: string; location: string; city: string; state: string; country: string; categories: string[]; keywords: string; per_category: number; status: string;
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
  const router = useRouter();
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

  const [edit, setEdit] = useState<Job | null>(null);
  const [del, setDel] = useState<Job | null>(null);

  /** Copy a job's search into the search bar so it can be changed and started again. */
  const again = (j: Job) => {
    setF({
      ...EMPTY, city: j.city, state: j.state, country: j.country || "India", keywords: j.keywords, perCategory: String(j.per_category),
      website: j.filters.website, social: j.filters.social, minRating: j.filters.minRating == null ? "" : String(j.filters.minRating),
      minReviews: j.filters.minReviews == null ? "" : String(j.filters.minReviews), maxReviews: j.filters.maxReviews == null ? "" : String(j.filters.maxReviews),
    });
    setCats(j.categories);
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast("Search copied to the bar above. Change anything, then press Search.", "info");
  };
  const remove = async (j: Job) => {
    setBusy(j.id + "delete");
    try {
      await api(`/api/discovery/${j.id}`, { method: "DELETE" });
      toast(`“${j.name}” deleted.${j.added ? ` Its ${j.added} businesses stay in Vendors.` : ""}`, "ok");
      setDel(null);
      void d.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't delete job", "error");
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
          <div className="relative flex min-w-[260px] flex-[2] items-center gap-1 rounded-[10px] border border-line bg-slate-50/60 pl-3 focus-within:border-blue-300 focus-within:bg-white">
            <MapPin className="size-4 shrink-0 text-muted" />
            <PlaceInput value={f.city} country={f.country} state={f.state} onChange={(city) => setF((x) => ({ ...x, city }))} onPick={(p) => setF((x) => ({ ...x, city: p.name, state: p.state || x.state }))}
              className="h-9 w-full min-w-0 bg-transparent text-[13px] outline-none" />
            <StatePick plain country={f.country} value={f.state} onChange={(state) => setF((x) => ({ ...x, state }))} className="h-9 w-44 min-w-0 border-l border-line bg-transparent px-2.5 text-[13px]" />
            <CountryPick plain value={f.country} onChange={(country) => setF((x) => ({ ...x, country, state: "", city: "" }))} className="h-9 w-40 min-w-0 rounded-r-[10px] border-l border-line bg-transparent px-2.5 text-[13px]" />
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
          <Button variant="dark" loading={busy === "start"} icon={<Play className="size-4" />} onClick={() => void create(true)}>Search</Button>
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
          <span>Businesses</span><span>Status</span><span>Progress</span><span>Results</span><span className="w-[252px] text-right">Actions</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          {d.data && jobs.length === 0 && (
            <div className="grid h-full place-items-center p-10 text-center">
              <div><Radar className="mx-auto size-8 text-muted/50" /><p className="mt-2 font-medium">No discovery jobs yet</p><p className="text-[13px] text-muted">Type an area above, pick categories and press Search.</p></div>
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
              <div key={j.id} role="link" tabIndex={0} title={`Open the ${j.added} businesses this job found in Vendors`}
                onClick={() => router.push(`/leads?job=${j.id}`)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) router.push(`/leads?job=${j.id}`); }}
                className="grid cursor-pointer items-center gap-x-4 gap-y-2 border-b border-line/70 px-5 py-3 transition hover:bg-blue-50/40 focus-visible:bg-blue-50/60 focus-visible:outline-none md:grid-cols-[minmax(0,2.2fr)_110px_minmax(0,1.4fr)_150px_auto]">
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
                <div className="flex w-full flex-wrap justify-end gap-1.5 md:w-[252px]" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  {["draft", "paused", "failed"].includes(j.status) && <Button size="sm" variant="dark" loading={busy === j.id + (j.status === "draft" ? "start" : "resume")} icon={<Play className="size-3.5" />} onClick={() => void act(j.id, j.status === "draft" ? "start" : "resume")}>{j.status === "draft" ? "Search" : "Resume"}</Button>}
                  {j.status === "running" && <Button size="sm" variant="secondary" loading={busy === j.id + "pause"} icon={<Pause className="size-3.5" />} onClick={() => void act(j.id, "pause")}>Pause</Button>}
                  {j.added > 0 && <Link href={`/leads?job=${j.id}`} title={`Review the ${j.added} businesses it found`} className={ICON} aria-label="Review businesses"><ListChecks className="size-4" /></Link>}
                  <button type="button" title="Edit job" onClick={() => setEdit(j)} className={ICON} aria-label="Edit job"><Pencil className="size-4" /></button>
                  {["completed", "cancelled", "failed"].includes(j.status) && <button type="button" title="Search again (copies this search to the bar above)" onClick={() => again(j)} className={ICON} aria-label="Search again"><RotateCcw className="size-4" /></button>}
                  {!["completed", "cancelled"].includes(j.status) && <button type="button" title="Cancel job" disabled={busy === j.id + "cancel"} onClick={() => void act(j.id, "cancel")} className={cx(ICON, "hover:border-rose-200 hover:text-rose-600")} aria-label="Cancel job"><Ban className="size-4" /></button>}
                  {j.status !== "running" && <button type="button" title="Delete job" onClick={() => setDel(j)} className={cx(ICON, "hover:border-rose-200 hover:text-rose-600")} aria-label="Delete job"><Trash2 className="size-4" /></button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {edit && <EditJob job={edit} categories={d.data?.categories || []} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void d.reload(); }} />}
      <Modal open={Boolean(del)} onClose={() => setDel(null)} title="Delete this job?">
        {del && <>
          <p className="text-[14px]"><b>{del.name}</b></p>
          <p className="mt-2 text-[13.5px] text-muted">Only the job is removed from this list.{del.added > 0 ? ` The ${del.added} businesses it found stay in Vendors, with their messages and notes.` : ""}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDel(null)}>Keep it</Button>
            <Button variant="danger" loading={busy === del.id + "delete"} icon={<Trash2 className="size-4" />} onClick={() => void remove(del)}>Delete job</Button>
          </div>
        </>}
      </Modal>
    </div>
  );
}

const ICON = "grid size-8 place-items-center rounded-full border border-line text-ink/70 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-40";

/** Edit a job: a finished or running job can be renamed; a draft, paused or failed job can also change its search. */
function EditJob({ job, categories, onClose, onSaved }: { job: Job; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const full = ["draft", "paused", "failed"].includes(job.status);
  const [v, setV] = useState({
    name: job.name, city: job.city, state: job.state, country: job.country || "India", keywords: job.keywords, perCategory: String(job.per_category),
    website: job.filters.website, social: job.filters.social,
    minRating: job.filters.minRating == null ? "" : String(job.filters.minRating), minReviews: job.filters.minReviews == null ? "" : String(job.filters.minReviews), maxReviews: job.filters.maxReviews == null ? "" : String(job.filters.maxReviews),
  });
  const [cats, setCats] = useState<string[]>(job.categories);
  const [other, setOther] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const toggle = (c: string) => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));
  const save = async () => {
    setSaving(true);
    try {
      await api(`/api/discovery/${job.id}`, {
        method: "PATCH",
        body: full
          ? { name: v.name, city: v.city, state: v.state, country: v.country, keywords: v.keywords, categories: cats, perCategory: Number(v.perCategory), filters: { website: v.website, social: v.social, minRating: v.minRating, minReviews: v.minReviews, maxReviews: v.maxReviews } }
          : { name: v.name, nameOnly: true },
      });
      toast("Job saved", "ok");
      onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save", "error");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Edit job" wide={full}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Job name" className="sm:col-span-2"><Input value={v.name} onChange={set("name")} /></Field>
        {full ? <>
          <Field label="City / area">
            <div className="relative rounded-[10px] border border-line bg-white px-3 focus-within:border-blue-300">
              <PlaceInput value={v.city} country={v.country} state={v.state} onChange={(city) => setV((x) => ({ ...x, city }))} onPick={(p) => setV((x) => ({ ...x, city: p.name, state: p.state || x.state }))} className="h-10 w-full bg-transparent text-[14px] outline-none" />
            </div>
          </Field>
          <Field label="State"><StatePick country={v.country} value={v.state} onChange={(state) => setV((x) => ({ ...x, state }))} className={PICK} /></Field>
          <Field label="Country"><CountryPick value={v.country} onChange={(country) => setV((x) => ({ ...x, country, state: "" }))} className={PICK} /></Field>
          <Field label="Keywords (optional)"><Input value={v.keywords} onChange={set("keywords")} /></Field>
          <Field label="Website"><Select value={v.website} onChange={set("website")}><option value="any">Any</option><option value="has">Has a website</option><option value="none">No website</option></Select></Field>
          <Field label="Social media"><Select value={v.social} onChange={set("social")}><option value="any">Any</option><option value="has">Has social links</option><option value="none">No social links</option></Select></Field>
          <Field label="Min rating"><Input type="number" step="0.1" min="0" max="5" value={v.minRating} onChange={set("minRating")} placeholder="Any" /></Field>
          <Field label="Per category"><Select value={v.perCategory} onChange={set("perCategory")}>{["10", "20", "40", "60", "100", "200", "500"].map((n) => <option key={n} value={n}>{n === "500" ? "All (up to 500)" : `${n} results`}</option>)}</Select></Field>
          <Field label="Min reviews"><Input type="number" min="0" value={v.minReviews} onChange={set("minReviews")} placeholder="Any" /></Field>
          <Field label="Max reviews"><Input type="number" min="0" value={v.maxReviews} onChange={set("maxReviews")} placeholder="Any" /></Field>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-[12.5px] font-medium">Categories <span className="text-muted">({cats.length} picked)</span></p>
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {[...categories, ...cats.filter((c) => !categories.includes(c))].map((c) => (
                <button key={c} type="button" onClick={() => toggle(c)} className={cx("flex items-center gap-1 rounded-[10px] border px-2.5 py-1 text-[12px] transition", cats.includes(c) ? "border-blue-600 bg-blue-600 text-white" : "border-line bg-white text-ink/70 hover:border-slate-300")}>
                  {cats.includes(c) && <Check className="size-3" />}{c}
                </button>
              ))}
              <span className="flex items-center rounded-[10px] border border-dashed border-line pl-2.5">
                <input className="h-7 w-28 bg-transparent text-[12px] outline-none" placeholder="Other category" value={other} onChange={(e) => setOther(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && other.trim()) { e.preventDefault(); if (!cats.includes(other.trim())) setCats([...cats, other.trim()]); setOther(""); } }} />
              </span>
            </div>
          </div>
          {job.status === "paused" && <p className="text-[12px] text-muted sm:col-span-2">If you change the area or categories, this job searches again from the start when you resume. Businesses already in Vendors are skipped.</p>}
        </> : <p className="text-[12.5px] text-muted sm:col-span-2">This job has {job.status === "running" ? "started" : "finished"}, so only its name can change. To search again with different settings, use <b>Search again</b>.</p>}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="dark" loading={saving} icon={<Check className="size-4" />} onClick={() => void save()}>Save</Button>
      </div>
    </Modal>
  );
}

/**
 * Suggestions: the browser asks the free OpenStreetMap place search directly (it allows this, and
 * some hosting servers are blocked by it), then our server, then a built-in list of major cities.
 */
async function findPlaces(q: string, country: string, state: string, signal: AbortSignal): Promise<Place[]> {
  const timeout = () => AbortSignal.any([signal, AbortSignal.timeout(6000)]);
  try {
    const r = await fetch(photonUrl(q, country), { signal: timeout() });
    if (r.ok) return parsePhoton(await r.json(), q, country, state);
  } catch (e) {
    if (signal.aborted) throw e;
  }
  try {
    const r = await fetch(`/api/places?${new URLSearchParams({ q, country, state })}`, { signal: timeout() });
    if (r.ok) return ((await r.json()) as { places?: Place[] }).places || [];
  } catch (e) {
    if (signal.aborted) throw e;
  }
  const local = localPlaces(q, country, state);
  if (local.length) return local;
  throw new Error("Place search unavailable");
}

const KIND_LABEL: Record<Place["kind"], string> = { city: "City", area: "Area", district: "District", state: "State" };

/**
 * "City / area" box with suggestions as you type (from OpenStreetMap, in the chosen country).
 * Shows whether the place exists: a green tick when picked, "not found" for names that don't exist.
 */
function PlaceInput({ value, country, state: stateName, onChange, onPick, className }: { value: string; country: string; state?: string; onChange: (v: string) => void; onPick: (p: Place) => void; className?: string }) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "list" | "none" | "picked" | "error">(value ? "picked" : "idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!typed.current) return;
    const q = value.trim();
    if (q.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const list = await findPlaces(q, country || "India", stateName || "", ctl.signal);
        setPlaces(list);
        setActive(0);
        // An exact name match counts as found even without picking it from the list.
        setState(list.length ? (list.some((p) => p.name.toLowerCase() === q.toLowerCase()) ? "picked" : "list") : "none");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState("error");
      }
    }, 300);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [value, country, stateName]);

  useEffect(() => {
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", down);
    return () => window.removeEventListener("mousedown", down);
  }, []);

  const pick = (p: Place) => { typed.current = false; onPick(p); setState("picked"); setOpen(false); };
  const q = value.trim();
  return (
    <div ref={box} className="flex w-full min-w-0 items-center">
      <input className={className} placeholder="City / area" value={value} name="vibly-place-search" autoComplete="off" spellCheck={false}
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          typed.current = true; setOpen(true); onChange(e.target.value);
          if (e.target.value.trim().length < 2) { setPlaces([]); setState("idle"); } else setState("loading");
        }}
        onKeyDown={(e) => {
          if (!open || !places.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(places.length - 1, a + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === "Enter" && state === "list") { e.preventDefault(); pick(places[active]); }
          else if (e.key === "Escape") setOpen(false);
        }} />
      <span className="shrink-0 pr-2" aria-live="polite">
        {state === "loading" && <Loader2 className="size-4 animate-spin text-muted" />}
        {state === "picked" && q && <span title="Place found"><CheckCircle2 className="size-4 text-emerald-600" /></span>}
        {state === "none" && <span title="Place not found"><AlertCircle className="size-4 text-rose-500" /></span>}
      </span>
      {open && q.length >= 2 && ["list", "none", "error", "picked"].includes(state) && (state !== "picked" || places.length > 0) && (
        <div className="absolute left-0 top-[calc(100%+6px)] z-40 w-full min-w-[280px] overflow-hidden rounded-[10px] border border-line bg-white shadow-xl">
          {state === "none" && <p className="flex items-start gap-2 px-3 py-3 text-[13px] text-rose-700"><AlertCircle className="mt-0.5 size-4 shrink-0" /><span>No city or area called <b>“{q}”</b> found in {stateName ? `${stateName}, ` : ""}{country || "India"}. Check the spelling, or try a nearby city.</span></p>}
          {state === "error" && <p className="px-3 py-3 text-[13px] text-muted">Couldn&apos;t check places right now. You can still type the name and press Search.</p>}
          {(state === "list" || state === "picked") && <>
            <p className="border-b border-line/70 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">{places.length} place{places.length === 1 ? "" : "s"} found</p>
            <ul id={listId} role="listbox" className="max-h-72 overflow-y-auto py-1">
              {places.map((p, i) => (
                <li key={`${p.name}|${p.label}|${i}`} role="option" aria-selected={i === active}>
                  <button type="button" onMouseEnter={() => setActive(i)} onClick={() => pick(p)}
                    className={cx("flex w-full items-center gap-2.5 px-3 py-2 text-left", i === active ? "bg-blue-50" : "hover:bg-slate-50")}>
                    <MapPin className="size-4 shrink-0 text-blue-600" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium">{p.name}</span><span className="block truncate text-[11.5px] text-muted">{p.label}</span></span>
                    <span className="shrink-0 rounded-[6px] bg-slate-100 px-1.5 py-0.5 text-[10.5px] text-ink/70">{KIND_LABEL[p.kind]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>}
        </div>
      )}
    </div>
  );
}

const PICK = "h-10 text-[14px]";

/** Every country (India first). Older jobs saved as "USA" or "UK" still show the right country. */
function CountryPick({ value, onChange, className, plain }: { value: string; onChange: (v: string) => void; className?: string; plain?: boolean }) {
  const code = countryCode(value) || "";
  const known = COUNTRIES.some((c) => c.code === code);
  return (
    <Select plain={plain} aria-label="Country" searchPlaceholder="Search countries…" className={className} value={known ? code : value || "IN"}
      onChange={(e) => onChange(COUNTRIES.find((c) => c.code === e.target.value)?.name || e.target.value)}>
      {!known && value && <option value={value}>{value}</option>}
      {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
    </Select>
  );
}

/** The states of the chosen country as a list; a text box for countries without a list. */
function StatePick({ country, value, onChange, className, plain }: { country: string; value: string; onChange: (v: string) => void; className?: string; plain?: boolean }) {
  const list = STATES[countryCode(country) || ""];
  if (!list) return <input aria-label="State / region" className={className} placeholder="State / region" value={value} onChange={(e) => onChange(e.target.value)} />;
  const inList = !value || list.some((s) => s.toLowerCase() === value.toLowerCase());
  return (
    <Select plain={plain} aria-label="State" searchPlaceholder="Search states…" className={className} value={inList ? list.find((s) => s.toLowerCase() === value.toLowerCase()) || "" : value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All states</option>
      {!inList && <option value={value}>{value}</option>}
      {list.map((s) => <option key={s} value={s}>{s}</option>)}
    </Select>
  );
}
