"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cx } from "@/components/ui";

/** Gradient palettes for KPIs: text, bars, soft wash and the glow blob. */
export const GRADIENTS = {
  green: { text: "from-emerald-500 to-teal-400", bar: "from-emerald-400 to-teal-300", wash: "from-emerald-50/80", blob: "bg-emerald-300/40", dot: "bg-emerald-400", icon: "from-emerald-400 to-teal-500 shadow-emerald-500/30" },
  blue: { text: "from-blue-600 to-sky-400", bar: "from-blue-500 to-sky-300", wash: "from-sky-50/90", blob: "bg-sky-300/45", dot: "bg-sky-400", icon: "from-sky-400 to-blue-600 shadow-blue-500/30" },
  violet: { text: "from-violet-600 to-fuchsia-400", bar: "from-violet-500 to-fuchsia-300", wash: "from-violet-50/80", blob: "bg-violet-300/40", dot: "bg-violet-400", icon: "from-violet-400 to-fuchsia-500 shadow-violet-500/30" },
  rose: { text: "from-rose-500 to-orange-400", bar: "from-rose-400 to-orange-300", wash: "from-rose-50/80", blob: "bg-rose-300/40", dot: "bg-rose-400", icon: "from-rose-400 to-orange-400 shadow-rose-500/30" },
  amber: { text: "from-amber-500 to-orange-400", bar: "from-amber-400 to-yellow-300", wash: "from-amber-50/80", blob: "bg-amber-300/40", dot: "bg-amber-400", icon: "from-amber-400 to-orange-500 shadow-amber-500/30" },
} as const;
export type Tone = keyof typeof GRADIENTS;

export const fmtPct = (v: number) => `${v.toFixed(2)}%`;

/** Thin vertical "barcode" bars: the first `pct` percent are coloured, the rest are pale. */
export function Barcode({ pct, tone, count = 56, height = 44 }: { pct: number; tone: Tone; count?: number; height?: number }) {
  const filled = Math.round((Math.max(0, Math.min(100, pct)) / 100) * count);
  return (
    <div className="flex items-end justify-between gap-[2px]" style={{ height }}>
      {Array.from({ length: count }).map((_, i) => (
        <span key={i} className={cx("grow-up w-[2px] rounded-[10px]", i < filled ? cx("bg-gradient-to-t", GRADIENTS[tone].bar) : "bg-slate-200")}
          style={{ height: `${i < filled ? 100 : 82 + ((i * 7) % 18)}%`, ["--d" as string]: `${i * 8}ms` }} />
      ))}
    </div>
  );
}

/** A small circular status mark next to a number (green tick, red triangle and so on). */
export function Mark({ tone, kind = "dot" }: { tone: Tone; kind?: "dot" | "up" | "down" }) {
  if (kind === "down") return <span className="inline-block size-0 border-x-[6px] border-b-[10px] border-x-transparent border-b-rose-400" />;
  return <span className={cx("inline-grid size-3.5 place-items-center rounded-full", GRADIENTS[tone].dot)}><span className="size-1.5 rounded-full bg-white/90" /></span>;
}

export function ArrowBtn({ href }: { href: string }) {
  return (
    <Link href={href} className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white text-ink shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:text-brand" aria-label="Open">
      <ArrowUpRight className="size-4" />
    </Link>
  );
}

/** The dashboard card shell: soft gradient wash, a coloured glow and a title row with an arrow button. */
export function KpiShell({ icon, title, sub, href, tone, children, className }: { icon: ReactNode; title: string; sub?: string; href?: string; tone: Tone; children: ReactNode; className?: string }) {
  return (
    <div className={cx("page-in relative flex h-full flex-col overflow-hidden rounded-[10px] border border-line/80 bg-gradient-to-br to-white p-5 shadow-[0_14px_36px_-22px_rgba(30,64,175,0.35)]", GRADIENTS[tone].wash, className)}>
      <span className={cx("pointer-events-none absolute -right-10 -top-12 size-40 rounded-full blur-3xl", GRADIENTS[tone].blob)} />
      <div className="relative flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-[15px] font-medium text-ink">{icon}{title}</p>
          {sub && <p className="mt-1 truncate text-[12px] text-muted">{sub}</p>}
        </div>
        {href && <ArrowBtn href={href} />}
      </div>
      <div className="relative flex flex-1 flex-col">{children}</div>
    </div>
  );
}

/** A KPI card: big gradient percentage, a mark, and barcode bars with labels at both ends. */
export function KpiCard({ icon, title, sub, href, tone, value, mark = "dot", left, right, pct }: {
  icon: ReactNode; title: string; sub?: string; href?: string; tone: Tone; value: string; mark?: "dot" | "down";
  left: { label: string; value: ReactNode }; right: { label: string; value: ReactNode }; pct: number;
}) {
  return (
    <KpiShell icon={icon} title={title} sub={sub} href={href} tone={tone}>
      <p className="mt-6 flex items-center gap-2.5">
        <span className={cx("text-grad bg-gradient-to-r text-[40px] font-light leading-none tracking-[-0.02em]", GRADIENTS[tone].text)}>{value}</span>
        <Mark tone={tone} kind={mark} />
      </p>
      <div className="mt-auto flex items-end justify-between pt-5 text-[11.5px] text-muted"><span>{left.label}</span><span>{right.label}</span></div>
      <div className="mt-1.5"><Barcode pct={pct} tone={tone} /></div>
      <div className="mt-1 flex justify-between text-[11px] text-muted/80"><span>{left.value}</span><span>{right.value}</span></div>
    </KpiShell>
  );
}

/** Small labelled number with a coloured mark, used in stat grids. */
export function MiniStat({ value, label, tone, kind = "dot" }: { value: ReactNode; label: string; tone: Tone; kind?: "dot" | "down" }) {
  return (
    <div>
      <p className="flex items-center gap-2 text-[17px] font-normal text-ink">{value}<Mark tone={tone} kind={kind} /></p>
      <p className="text-[11.5px] text-muted">{label}</p>
    </div>
  );
}


/** Compact KPI card for working pages: the Overview's tinted wash, a gradient icon, the label,
 *  a gradient number and an optional thin meter. Clickable when given href or onClick. */
export function StatCard({ icon, label, value, sub, tone, pct, href, onClick, active }: {
  icon: ReactNode; label: string; value: ReactNode; sub?: ReactNode; tone: Tone; pct?: number; href?: string; onClick?: () => void; active?: boolean;
}) {
  const g = GRADIENTS[tone];
  const body = (
    <>
      <span className={cx("pointer-events-none absolute -right-8 -top-10 size-24 rounded-full blur-2xl", g.blob)} />
      <div className="relative flex items-center gap-3">
        <span className={cx("grid size-9 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br text-white shadow-md [&_svg]:size-4", g.icon)}>{icon}</span>
        <div className="min-w-0 flex-1 text-left">
          <p className="truncate text-[11.5px] text-muted">{label}</p>
          <p className={cx("text-grad bg-gradient-to-r text-[22px] font-light leading-[1.15] tabular-nums", g.text)}>{value}</p>
        </div>
        {sub != null && <span className="hidden shrink-0 self-end pb-0.5 text-[11px] text-muted sm:block">{sub}</span>}
      </div>
      {pct != null && (
        <div className="relative mt-2 h-1 overflow-hidden rounded-full bg-white/90 ring-1 ring-line/60">
          <span className={cx("block h-full rounded-full bg-gradient-to-r transition-all duration-700", g.bar)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </div>
      )}
    </>
  );
  const cls = cx(
    "page-in relative flex flex-col justify-center overflow-hidden rounded-[10px] border bg-gradient-to-br to-white px-3.5 py-2.5 shadow-[0_12px_30px_-22px_rgba(30,64,175,0.45)]",
    g.wash, active ? "border-blue-300 ring-2 ring-blue-200/70" : "border-line/80",
    (href || onClick) && "transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-22px_rgba(30,64,175,0.55)]",
  );
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cx(cls, "w-full")}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** A row of StatCards: two per row on phones, four on wider screens. */
export function StatRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>{children}</div>;
}
