"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Bot, Clapperboard, Inbox, LayoutGrid, Loader2, LogOut, Menu, Radar, Search, Settings, Users, X } from "lucide-react";
import { RobotHead } from "robot-heads";
import { ASSISTANT, AssistantDock, dockStore, useAiStatus } from "@/components/assistant";
import { ToastProvider, cx } from "@/components/ui";
import { clearApiCache } from "@/lib/client";
import { InstallApp, OfflineNotice, PwaSetup } from "@/components/pwa";

type Me = { user: { name: string; email: string } | null; setupNeeded: boolean };
type Counts = Record<string, number>;

const NAV = [
  { href: "/overview", label: "Overview", icon: LayoutGrid },
  { href: "/home", label: "Assistant", icon: Bot, tag: "ai" },
  { href: "/discovery", label: "Discovery", icon: Radar },
  { href: "/leads", label: "Vendors", icon: Users, count: "all" },
  { href: "/inbox", label: "Inbox", icon: Inbox, count: "unread", alert: true },
  { href: "/demos", label: "Demo", icon: Clapperboard },
  { href: "/settings", label: "Settings", icon: Settings },
];
const PIPELINE = [
  { id: "attention", label: "Needs you", dot: "bg-rose-400" },
  { id: "new", label: "New", dot: "bg-slate-300" },
  { id: "drafted", label: "Drafted", dot: "bg-violet-400" },
  { id: "contacted", label: "Contacted", dot: "bg-sky-400" },
  { id: "replied", label: "Replied", dot: "bg-amber-400" },
  { id: "interested", label: "Interested", dot: "bg-emerald-400" },
  { id: "onboarded", label: "Details received", dot: "bg-teal-500" },
];

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [counts, setCounts] = useState<Counts>({});
  const [mobile, setMobile] = useState(false);
  const ai = useAiStatus();
  useEffect(() => {
    let live = true;
    fetch("/api/auth/me").then((r) => r.json()).then((m: Me) => {
      if (!live) return;
      if (!m.user) router.replace("/login");
      else setMe(m);
    });
    return () => { live = false; };
  }, [router]);
  // Opening the app also checks the reply inbox, so new email replies show up without waiting.
  const signedIn = Boolean(me?.user);
  useEffect(() => {
    if (!signedIn) return;
    fetch("/api/outreach/check-inbox", { method: "POST" }).then((r) => (r.ok ? r.json() : null))
      .then((r: { added?: number } | null) => {
        if (!r?.added) return;
        fetch("/api/leads/counts").then((x) => (x.ok ? x.json() : null)).then((d: { counts?: Counts } | null) => { if (d?.counts) setCounts(d.counts); }).catch(() => null);
      }).catch(() => null);
  }, [signedIn]);
  useEffect(() => {
    let live = true;
    fetch("/api/leads/counts").then((r) => (r.ok ? r.json() : null)).then((d: { counts?: Counts } | null) => { if (live && d?.counts) setCounts(d.counts); }).catch(() => null);
    return () => { live = false; };
  }, [path]);

  if (!me?.user) return <div className="grid h-screen place-items-center"><Loader2 className="size-6 animate-spin text-muted" /></div>;

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    clearApiCache();
    router.replace("/login");
  };
  const sky = path.startsWith("/overview");

  return (
    <ToastProvider>
      <div className={cx("min-h-screen", sky ? "sky-bg" : "work-bg")}>
        {/* Phone: small bar with a menu button */}
        <div className="flex items-center gap-3 px-4 pt-4 lg:hidden">
          <button onClick={() => setMobile(true)} className="grid size-10 place-items-center rounded-[10px] bg-white shadow-sm" aria-label="Open menu"><Menu className="size-5" /></button>
          <span className="font-semibold">Vibly</span>
        </div>
        {mobile && <div className="fixed inset-0 z-[52] bg-slate-900/30 lg:hidden" onClick={() => setMobile(false)} />}

        <aside className={cx("fixed inset-y-3 left-3 z-[55] w-[236px] flex-col rounded-[10px] border border-white/80 bg-white/90 p-3 shadow-[0_20px_50px_-25px_rgba(15,27,45,0.35)] backdrop-blur-xl lg:flex", mobile ? "flex" : "hidden")}>
          <div className="flex items-center gap-2.5 px-2 pb-3 pt-1">
            <RobotHead state="idle" size={34} antenna={false} floorShadow={false} aria-label="Vibly" />
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold leading-tight">Vibly</p>
              <p className="text-[11px] text-muted">Client outreach agent</p>
            </div>
            <button onClick={() => setMobile(false)} className="grid size-8 place-items-center rounded-[10px] text-muted lg:hidden" aria-label="Close menu"><X className="size-4" /></button>
          </div>

          <SearchBox onDone={() => setMobile(false)} />

          <p className="mb-1 mt-4 px-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted/80">Menu</p>
          <nav className="space-y-0.5">
            {NAV.map((n) => {
              const active = path.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} onClick={() => setMobile(false)}
                  className={cx("flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-[13.5px] transition", active ? "bg-[#0f1b2d] text-white shadow-md shadow-slate-900/20" : "text-ink/75 hover:bg-slate-100 hover:text-ink")}>
                  <n.icon className="size-[17px]" />{n.label}
                  {n.tag && ai.data && <span title={ai.data.message} className={cx("ml-auto rounded-[10px] px-2 py-0.5 text-[10px] font-medium", active ? "bg-white/15 text-white" : ai.data.state === "ready" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>{ai.data.state === "ready" ? "AI on" : "AI off"}</span>}
                  {n.count && ("alert" in n && n.alert
                    ? (counts[n.count] ?? 0) > 0 && <span title="Businesses with replies you haven't read" className="ml-auto rounded-full bg-sky-600 px-1.5 text-[11px] font-semibold leading-[18px] text-white tabular-nums">{counts[n.count]}</span>
                    : <span className={cx("ml-auto text-[11.5px] tabular-nums", active ? "text-white/60" : "text-muted")}>{counts[n.count] ?? 0}</span>)}
                </Link>
              );
            })}
          </nav>

          {/* Pipeline scrolls on short screens so the footer below always stays visible */}
          <div className="no-scrollbar -mx-1 mt-4 min-h-0 flex-1 overflow-y-auto px-1">
            <p className="mb-1 px-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted/80">Pipeline</p>
            <Suspense fallback={null}><PipelineLinks path={path} counts={counts} onPick={() => setMobile(false)} /></Suspense>
          </div>

          <div className="shrink-0 space-y-1.5 border-t border-line/70 pt-2.5">
            <InstallApp />
            <AskVibly path={path} replies={counts.replied || 0} onPick={() => setMobile(false)} />
            <div className="flex items-center gap-2.5 rounded-[10px] px-1.5 py-1">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#60a5fa] to-[#1d4ed8] text-[11px] font-semibold text-white">{(me.user.name || me.user.email).slice(0, 2).toUpperCase()}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[12.5px] font-medium">{me.user.name}</span><span className="block truncate text-[11px] text-muted">{me.user.email}</span></span>
              <button onClick={() => void logout()} className="grid size-8 place-items-center rounded-[10px] text-muted hover:bg-slate-100 hover:text-ink" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 px-4 pb-24 pt-4 lg:ml-[248px] lg:px-5 lg:pb-6">{children}</main>
        <AssistantDock />
        <PwaSetup />
        <OfflineNotice />
      </div>
    </ToastProvider>
  );
}

function SearchBox({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); router.push(`/leads?q=${encodeURIComponent(q)}`); onDone(); }} className="flex h-9 items-center gap-2 rounded-[10px] bg-slate-100/80 px-3 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-200">
      <Search className="size-4 text-muted" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search vendors" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted/70" />
    </form>
  );
}

function PipelineLinks({ path, counts, onPick }: { path: string; counts: Counts; onPick: () => void }) {
  const params = useSearchParams();
  const status = path.startsWith("/leads") ? params.get("status") : null;
  return (
    <div className="space-y-0.5">
      {PIPELINE.map((p) => (
        <Link key={p.id} href={`/leads?status=${p.id}`} onClick={onPick}
          className={cx("flex items-center gap-3 rounded-[10px] px-2.5 py-[5px] text-[13px] transition", status === p.id ? "bg-blue-50 font-medium text-blue-700" : "text-ink/70 hover:bg-slate-100 hover:text-ink")}>
          <span className={cx("ml-1 size-2 rounded-full", p.dot)} />{p.label}
          <span className="ml-auto text-[11.5px] tabular-nums text-muted">{counts[p.id] ?? 0}</span>
        </Link>
      ))}
    </div>
  );
}

/** Sidebar shortcut to Vibly: opens the assistant panel, or the Assistant page where the chat is on screen already. */
function AskVibly({ path, replies, onPick }: { path: string; replies: number; onPick: () => void }) {
  const onPage = path.startsWith("/home") || path.startsWith("/overview");
  const inner = (
    <>
      <span className="relative shrink-0">
        <RobotHead state="happy" size={34} antenna={false} floorShadow={false} aria-label={ASSISTANT} />
        {replies > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-rose-500 text-[9px] font-semibold text-white ring-2 ring-white">{replies}</span>}
      </span>
      <span className="min-w-0 text-left">
        <span className="block text-[12.5px] font-medium text-white">Ask {ASSISTANT}</span>
        <span className="block truncate text-[11px] text-white/70">{replies ? `${replies} new ${replies === 1 ? "reply" : "replies"} waiting` : "Status, tasks, how-to"}</span>
      </span>
    </>
  );
  const cls = "flex w-full items-center gap-2.5 rounded-[10px] bg-gradient-to-br from-[#1e3a8a] via-[#2563eb] to-[#38bdf8] px-2.5 py-2 shadow-md shadow-blue-600/25 transition hover:brightness-110";
  if (onPage) return <Link href="/home" onClick={onPick} className={cls}>{inner}</Link>;
  return <button type="button" onClick={() => { dockStore.set(!dockStore.get()); onPick(); }} className={cls}>{inner}</button>;
}
