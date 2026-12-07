"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cx } from "@/components/ui";

/** Gradient palettes for KPIs: text, bars, soft wash and the glow blob. */
export const GRADIENTS = {
  green: { text: "from-emerald-500 to-teal-400", bar: "from-emerald-400 to-teal-300", wash: "from-emerald-50/80", blob: "bg-emerald-300/40", dot: "bg-emerald-400" },
  blue: { text: "from-blue-600 to-sky-400", bar: "from-blue-500 to-sky-300", wash: "from-sky-50/90", blob: "bg-sky-300/45", dot: "bg-sky-400" },
  violet: { text: "from-violet-600 to-fuchsia-400", bar: "from-violet-500 to-fuchsia-300", wash: "from-violet-50/80", blob: "bg-violet-300/40", dot: "bg-violet-400" },
  rose: { text: "from-rose-500 to-orange-400", bar: "from-rose-400 to-orange-300", wash: "from-rose-50/80", blob: "bg-rose-300/40", dot: "bg-rose-400" },
  amber: { text: "from-amber-500 to-orange-400", bar: "from-amber-400 to-yellow-300", wash: "from-amber-50/80", blob: "bg-amber-300/40", dot: "bg-amber-400" },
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
    <div className={cx("page-in relative overflow-hidden rounded-[10px] border border-line/80 bg-gradient-to-br to-white p-5 shadow-[0_14px_36px_-22px_rgba(30,64,175,0.35)]", GRADIENTS[tone].wash, className)}>
      <span className={cx("pointer-events-none absolute -right-10 -top-12 size-40 rounded-full blur-3xl", GRADIENTS[tone].blob)} />
      <div className="relative flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-medium text-ink">{icon}{title}</p>
          {sub && <p className="mt-1 text-[12px] text-muted">{sub}</p>}
        </div>
        {href && <ArrowBtn href={href} />}
      </div>
      <div className="relative">{children}</div>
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
      <div className="mt-5 flex items-end justify-between text-[11.5px] text-muted"><span>{left.label}</span><span>{right.label}</span></div>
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

/** Compact gradient stat tile for page headers (number + label). */
export function StatTile({ label, value, tone, sub }: { label: string; value: ReactNode; tone: Tone; sub?: string }) {
  return (
    <div className={cx("relative overflow-hidden rounded-[10px] border border-line/80 bg-gradient-to-br to-white px-4 py-3.5", GRADIENTS[tone].wash)}>
      <span className={cx("pointer-events-none absolute -right-6 -top-8 size-24 rounded-full blur-2xl", GRADIENTS[tone].blob)} />
      <p className="relative text-[12px] text-muted">{label}</p>
      <p className={cx("text-grad relative mt-1 bg-gradient-to-r text-[28px] font-light leading-none", GRADIENTS[tone].text)}>{value}</p>
      {sub && <p className="relative mt-1 text-[11px] text-muted">{sub}</p>}
    </div>
  );
}
