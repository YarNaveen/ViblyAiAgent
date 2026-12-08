"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { WorkSite } from "@/content/work";
import { ReelAd } from "../media";
import { P, Reveal, SampleBadge, ScrollWords } from "../kit";

const S = "var(--w-serif)";
const B = "var(--w-geist)";
const GOLD = "#d9b26a";

export function PortfolioSite({ site }: { site: WorkSite }) {
  // Mouse parallax for the hero photos
  const [mx, setMx] = useState({ x: 0, y: 0 });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLoaded(true), 250); return () => clearTimeout(t); }, []);

  // Horizontal gallery driven by vertical scroll
  const hRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [hp, setHp] = useState(0);
  const [shift, setShift] = useState(0);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = 0;
      const el = hRef.current, tr = trackRef.current;
      if (!el || !tr) return;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height - window.innerHeight)));
      setHp(p);
      setShift(p * Math.max(0, tr.scrollWidth - window.innerWidth + 48));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, []);

  // Project list with a photo that follows the cursor
  const [hov, setHov] = useState(-1);
  const [cur, setCur] = useState({ x: 0, y: 0 });

  const gallery = [1, 4, 2, 7, 5, 0, 3, 10, 6, 9];
  const projects = [
    { n: "Monsoon", c: "Fashion editorial", y: "2026", p: 1 },
    { n: "Faces of Dharavi", c: "Personal series", y: "2026", p: 3 },
    { n: "Kalki skincare", c: "Brand campaign", y: "2025", p: 5 },
    { n: "Studio 4 portraits", c: "Portraits", y: "2025", p: 2 },
    { n: "Ira & Kabir", c: "Wedding", y: "2025", p: 7 },
    { n: "Night shift", c: "Magazine cover", y: "2024", p: 9 },
  ];
  const fan = [
    { p: 2, r: -9, x: -250, y: 30 },
    { p: 0, r: 0, x: 0, y: -10 },
    { p: 6, r: 8, x: 250, y: 40 },
  ];

  return (
    <div className="min-h-screen bg-[#0c0c0b] text-[#efebe3]" style={{ fontFamily: B }} onMouseMove={(e) => setMx({ x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 })}>
      <header className="fixed inset-x-0 top-0 z-50 flex items-center justify-between px-6 py-5 mix-blend-difference md:px-10">
        <a href="#" className="text-[15px] tracking-[-0.01em]">Aarav Mehta</a>
        <nav className="flex items-center gap-6 text-[14px]"><a href="#work">Work</a><a href="#about">About</a><a href="#contact">Contact</a></nav>
      </header>

      {/* Hero */}
      <section className="relative flex h-screen min-h-[720px] flex-col items-center justify-center overflow-hidden px-4">
        <p className="w-up absolute left-6 top-24 text-[13px] text-white/50 md:left-10">Portrait · Fashion · Brand<br />Mumbai, India</p>
        <p className="w-up absolute right-6 top-24 flex items-center gap-2 text-[13px] text-white/70 md:right-10"><span className="size-2 rounded-full bg-[#6fdc8c]" style={{ animation: "w-blink 1.6s infinite" }} />Booking Jan–Mar 2027</p>
        <h1 className="relative z-10 text-center leading-[.82] tracking-[-0.04em]" style={{ fontFamily: S }}>
          <span className="block overflow-hidden text-[clamp(90px,17vw,270px)]">{"Aarav".split("").map((c, i) => <span key={i} className="w-rise inline-block" style={{ animationDelay: `${0.1 + i * 0.06}s` }}>{c}</span>)}</span>
          <span className="block overflow-hidden text-[clamp(90px,17vw,270px)] italic" style={{ color: GOLD }}>{"Mehta".split("").map((c, i) => <span key={i} className="w-rise inline-block" style={{ animationDelay: `${0.4 + i * 0.06}s` }}>{c}</span>)}</span>
        </h1>
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          {fan.map((f, i) => (
            <img key={i} src={P(site, f.p, 700)} alt="" className="absolute h-[300px] w-[220px] rounded-[6px] object-cover shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)] md:h-[380px] md:w-[280px]"
              style={{
                transform: loaded ? `translate(${f.x + mx.x * (30 + i * 25)}px, ${f.y + mx.y * (20 + i * 15)}px) rotate(${f.r}deg)` : "translate(0, 60px) rotate(0deg) scale(.85)",
                opacity: loaded ? (i === 1 ? 0.55 : 0.4) : 0,
                transition: loaded ? "transform 1.6s cubic-bezier(.2,.75,.2,1), opacity 1.2s" : "none",
              }} />
          ))}
        </div>
        <p className="w-up absolute bottom-10 max-w-[420px] text-center text-[15px] leading-relaxed text-white/60" style={{ animationDelay: ".9s" }}>{site.intro}</p>
      </section>

      {/* Horizontal gallery */}
      <section id="work" ref={hRef} className="relative h-[320vh]">
        <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
          <div className="mb-8 flex items-end justify-between px-6 md:px-10">
            <h2 className="text-[clamp(44px,6vw,96px)] leading-none tracking-[-0.03em]" style={{ fontFamily: S }}>Selected <i style={{ color: GOLD }}>frames</i></h2>
            <span className="text-[13px] tabular-nums text-white/50">{String(Math.min(gallery.length, Math.floor(hp * gallery.length) + 1)).padStart(2, "0")} / {gallery.length}</span>
          </div>
          <div ref={trackRef} className="flex gap-5 pl-6 will-change-transform md:pl-10" style={{ transform: `translateX(${-shift}px)` }}>
            {gallery.map((p, i) => (
              <figure key={i} className="shrink-0">
                <div className={`overflow-hidden rounded-[4px] ${i % 3 === 1 ? "h-[52vh] w-[34vh]" : "h-[52vh] w-[44vh]"}`}><img src={P(site, p, 900)} alt="" className="size-full object-cover transition duration-700 hover:scale-105" /></div>
                <figcaption className="mt-3 text-[12px] text-white/45">No. {String(i + 1).padStart(2, "0")}</figcaption>
              </figure>
            ))}
          </div>
          <div className="mx-6 mt-10 h-px bg-white/10 md:mx-10"><div className="h-px origin-left bg-white/70" style={{ transform: `scaleX(${hp})` }} /></div>
        </div>
      </section>

      {/* Project index */}
      <section className="relative px-6 py-28 md:px-10" onMouseMove={(e) => setCur({ x: e.clientX, y: e.clientY })} onMouseLeave={() => setHov(-1)}>
        <p className="mb-8 text-[13px] text-white/45">Index</p>
        <ul>
          {projects.map((p, i) => (
            <li key={p.n} onMouseEnter={() => setHov(i)} className="grid cursor-pointer grid-cols-[1fr_auto] items-baseline gap-4 border-t border-white/10 py-6 transition-colors md:grid-cols-[1.4fr_1fr_auto]" style={{ color: hov === -1 || hov === i ? "#efebe3" : "rgba(239,235,227,.3)" }}>
              <span className="text-[clamp(34px,4.4vw,68px)] leading-none tracking-[-0.03em]" style={{ fontFamily: S }}>{p.n}</span>
              <span className="hidden text-[14px] md:block">{p.c}</span><span className="text-[14px] tabular-nums">{p.y}</span>
            </li>
          ))}
        </ul>
        <div className="pointer-events-none fixed left-0 top-0 z-40 h-[300px] w-[230px] overflow-hidden rounded-[4px] transition-[opacity,transform] duration-300" style={{ transform: `translate(${cur.x + 24}px, ${cur.y - 150}px) rotate(${hov % 2 ? 4 : -4}deg) scale(${hov >= 0 ? 1 : 0.6})`, opacity: hov >= 0 ? 1 : 0 }}>
          {projects.map((p, i) => <img key={p.n} src={P(site, p.p, 500)} alt="" className="absolute inset-0 size-full object-cover transition-opacity duration-300" style={{ opacity: hov === i ? 1 : 0 }} />)}
        </div>
      </section>

      {/* About */}
      <section id="about" className="grid gap-12 px-6 py-28 md:grid-cols-[1fr_1.4fr] md:px-10">
        <Reveal scale={0.95} className="h-[560px] overflow-hidden rounded-[4px]"><img src={P(site, 11, 1100)} alt="Aarav Mehta" className="size-full object-cover grayscale" /></Reveal>
        <div>
          <p className="text-[13px] text-white/45">About</p>
          <ScrollWords from={0.15} className="mt-6 text-[clamp(26px,2.8vw,42px)] leading-[1.2] tracking-[-0.015em]" style={{ fontFamily: S }} text={`${site.about.text} Nine years, sixty brands and three magazine covers later, the brief is still the same: make people look like themselves on their best day.`} />
          <div className="mt-12 grid grid-cols-3 border-t border-white/10 pt-6">{site.about.stats.map(([n, l]) => <div key={l}><p className="text-[40px] leading-none" style={{ fontFamily: S, color: GOLD }}>{n}</p><p className="mt-2 text-[13px] text-white/50">{l}</p></div>)}</div>
        </div>
      </section>

      {/* Services */}
      <section className="px-6 pb-28 md:px-10">
        <p className="text-[13px] text-white/45">Services</p>
        <div className="mt-6 grid gap-px overflow-hidden rounded-[6px] bg-white/10 md:grid-cols-4">
          {[["Portraits", "Studio or location, 1–2 hours, 10 retouched frames.", "from ₹6,500"], ["Fashion", "Editorials and lookbooks with styling and casting.", "from ₹45,000"], ["Brand", "Campaigns, product and team photography.", "from ₹60,000"], ["Weddings", "Candid coverage plus a short film, two shooters.", "from ₹1.8 L"]].map(([t, d, p], i) => (
            <Reveal key={t} delay={i * 100} className="flex min-h-[260px] flex-col bg-[#0c0c0b] p-6 transition hover:bg-[#151513]">
              <span className="text-[13px] text-white/40">0{i + 1}</span><h3 className="mt-auto text-[38px] leading-none" style={{ fontFamily: S }}>{t}</h3><p className="mt-3 text-[14px] text-white/55">{d}</p><p className="mt-4 text-[13px]" style={{ color: GOLD }}>{p}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Reels */}
      <section className="px-6 pb-28 md:px-10">
        <div className="flex flex-wrap items-end justify-between gap-6"><h2 className="text-[clamp(44px,6vw,96px)] leading-none tracking-[-0.03em]" style={{ fontFamily: S }}>Behind <i style={{ color: GOLD }}>the lens</i></h2><p className="max-w-[340px] text-[14px] text-white/55">Short films from shoots and sets.</p></div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">{site.reels.map((r, i) => <Reveal key={i} delay={i * 100}><ReelAd site={site} reel={r} /></Reveal>)}</div>
      </section>

      {/* Contact */}
      <section id="contact" className="px-6 pb-24 pt-10 md:px-10">
        <Reveal><p className="text-[13px] text-white/45">“{site.quote.text}” · {site.quote.who}</p></Reveal>
        <h2 className="mt-16 text-[clamp(56px,10vw,170px)] leading-[.9] tracking-[-0.04em]" style={{ fontFamily: S }}>Let&apos;s make<br />something <i style={{ color: GOLD }}>honest.</i></h2>
        <a href="#" className="group mt-12 inline-flex items-center gap-3 border-b border-white/30 pb-2 text-[clamp(20px,2.4vw,32px)]">hello@aaravmehta.in<ArrowUpRight className="size-7 transition group-hover:-translate-y-1 group-hover:translate-x-1" /></a>
        <div className="mt-20 flex flex-wrap justify-between gap-4 border-t border-white/10 pt-6 text-[13px] text-white/45"><span>{site.contact.address} · {site.contact.phone}</span><span>Instagram · Behance</span><span>Sample website made with Vibly · Photos & video: Pexels</span></div>
      </section>
      <SampleBadge site={site} dark={false} />
    </div>
  );
}
