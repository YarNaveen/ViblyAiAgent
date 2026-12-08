"use client";
/* Shared motion pieces for the sample websites. */
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { px, type WorkSite } from "@/content/work";

export const P = (site: WorkSite, i: number, w = 1400) => px(site.photos[i % site.photos.length], w);
const EASE = "cubic-bezier(.2,.75,.2,1)";

/** True once the element has scrolled into view. */
export function useInView<T extends HTMLElement = HTMLDivElement>(threshold = 0.15, once = true) {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setOn(true); if (once) io.disconnect(); } else if (!once) setOn(false);
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, once]);
  return [ref, on] as const;
}

/** How far an element has travelled through the viewport: 0 as it enters at the bottom, 1 as it leaves at the top. */
export function useProgress<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      setP(Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);
  return [ref, p] as const;
}

/** Window scroll position (throttled to animation frames). */
export function useScrollY() {
  const [y, setY] = useState(0);
  useEffect(() => {
    let raf = 0;
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; setY(window.scrollY); }); };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);
  return y;
}

type RevealProps = { children: ReactNode; className?: string; style?: CSSProperties; delay?: number; y?: number; x?: number; scale?: number; blur?: boolean; duration?: number };
/** Fades (and slides, scales or unblurs) its children in when they scroll into view. */
export function Reveal({ children, className = "", style, delay = 0, y = 32, x = 0, scale = 1, blur = false, duration = 900 }: RevealProps) {
  const [ref, on] = useInView(0.12);
  return (
    <div ref={ref} className={className} style={{
      ...style,
      opacity: on ? 1 : 0,
      transform: on ? "none" : `translate(${x}px, ${y}px) scale(${scale})`,
      filter: blur ? (on ? "blur(0)" : "blur(10px)") : undefined,
      transition: `opacity ${duration}ms ${delay}ms ${EASE}, transform ${duration}ms ${delay}ms ${EASE}, filter ${duration}ms ${delay}ms ${EASE}`,
    }}>{children}</div>
  );
}

/** A heading whose words rise one after another from behind a mask. */
export function Words({ text, className = "", style, delay = 0, stagger = 70, blur = false }: { text: string; className?: string; style?: CSSProperties; delay?: number; stagger?: number; blur?: boolean }) {
  const [ref, on] = useInView<HTMLSpanElement>(0.2);
  return (
    <span ref={ref} className={className} style={style}>
      {text.split(" ").map((w, i) => (
        <span key={i} className="inline-block overflow-hidden pb-[0.12em] align-top [margin-bottom:-0.12em]">
          <span className="inline-block" style={{
            transform: on ? "none" : "translateY(105%)", opacity: on ? 1 : 0, filter: blur && !on ? "blur(8px)" : undefined,
            transition: `transform 1s ${delay + i * stagger}ms ${EASE}, opacity 1s ${delay + i * stagger}ms ${EASE}, filter 1s ${delay + i * stagger}ms ${EASE}`,
          }}>{w}&nbsp;</span>
        </span>
      ))}
    </span>
  );
}

/** Paragraph whose words darken one by one as it scrolls past (a "reading" effect). */
export function ScrollWords({ text, className = "", from = 0.18, style }: { text: string; className?: string; from?: number; style?: CSSProperties }) {
  const [ref, p] = useProgress<HTMLParagraphElement>();
  const words = text.split(" ");
  const k = Math.min(1, Math.max(0, (p - 0.12) / 0.45)) * words.length;
  return <p ref={ref} className={className} style={style}>{words.map((w, i) => <span key={i} style={{ opacity: i < k ? 1 : from, transition: "opacity .3s" }}>{w} </span>)}</p>;
}

/** Counts up to the number inside a label such as "1,200+" or "4.8★" when it comes into view. */
export function CountUp({ value, className = "", style }: { value: string; className?: string; style?: CSSProperties }) {
  const [ref, on] = useInView<HTMLSpanElement>(0.4);
  const m = /([\d,.]+)/.exec(value);
  const [n, setN] = useState(0);
  const target = m ? parseFloat(m[1].replace(/,/g, "")) : 0;
  const decimals = m && m[1].includes(".") ? m[1].split(".")[1].length : 0;
  useEffect(() => {
    if (!on || !m) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 1600);
      setN(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return <span className={className} style={style}>{value}</span>;
  const shown = decimals ? n.toFixed(decimals) : Math.round(n).toLocaleString("en-IN");
  return <span ref={ref} className={className} style={style}>{value.slice(0, m.index)}{shown}{value.slice(m.index + m[1].length)}</span>;
}

/** An endless horizontal strip. */
export function Marquee({ children, seconds = 40, reverse = false, className = "" }: { children: ReactNode; seconds?: number; reverse?: boolean; className?: string }) {
  return (
    <div className={`overflow-hidden ${className}`}>
      <div className="flex w-max" style={{ animation: `marquee-x ${seconds}s linear infinite ${reverse ? "reverse" : ""}` }}>
        <div className="flex shrink-0">{children}</div>
        <div className="flex shrink-0" aria-hidden>{children}</div>
      </div>
    </div>
  );
}

/** An image that drifts slower than the page as it scrolls. */
export function Parallax({ src, className = "", amount = 80, imgClass = "", alt = "" }: { src: string; className?: string; amount?: number; imgClass?: string; alt?: string }) {
  const [ref, p] = useProgress();
  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" className={`size-full object-cover will-change-transform ${imgClass}`} style={{ transform: `translateY(${(p - 0.5) * amount}px) scale(${1 + amount / 900})` }} />
    </div>
  );
}

/** The small "this is a Vibly sample" pill, kept out of each design's own navigation. */
export function SampleBadge({ site, dark = true }: { site: WorkSite; dark?: boolean }) {
  return (
    <div className={`fixed bottom-4 left-4 z-[80] flex items-center gap-1 rounded-full p-1 text-[12px] shadow-[0_10px_30px_-10px_rgba(0,0,0,.5)] backdrop-blur ${dark ? "bg-[#111]/90 text-white/85" : "bg-white/90 text-black/75"}`} style={{ fontFamily: "var(--font-inter)" }}>
      <Link href="/#work" className="flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:opacity-100"><ArrowLeft className="size-3.5" /> Vibly</Link>
      <span className="hidden pr-2 opacity-70 sm:block">Sample {site.label.toLowerCase()} site</span>
      <Link href="/signup" className={`rounded-full px-3 py-1.5 font-medium ${dark ? "bg-white text-[#111]" : "bg-[#111] text-white"}`}>Make mine</Link>
    </div>
  );
}

/** Live clock text (updates every second), used by the clinic and café. */
export function useClock(tz = "Asia/Kolkata") {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  const fmt = (o: Intl.DateTimeFormatOptions) => (now ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...o }).format(now) : "--:--");
  return { now, hm: fmt({ hour: "2-digit", minute: "2-digit", hour12: false }), hms: fmt({ hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) };
}
