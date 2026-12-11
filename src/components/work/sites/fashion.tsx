"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import type { WorkSite } from "@/content/work";
import { ReelAd } from "../media";
import { Marquee, P, Reveal, SampleBadge } from "../kit";

const F = "var(--w-brico)";
const MOODS = [
  { n: "Mango", bg: "#fbe6b3", deep: "#f3c75f", ink: "#5a3d00" },
  { n: "Pista", bg: "#dcebc9", deep: "#a9cf86", ink: "#2c4a1a" },
  { n: "Gulab", bg: "#f8d3d9", deep: "#f0a3b1", ink: "#6b1f2f" },
  { n: "Lilac", bg: "#dcd7f5", deep: "#b2a8ea", ink: "#2e2563" },
];
/* Product shots on white, blended onto the colour behind them. */
const PRODUCTS = [
  { i: 15, n: "Cloud knit", p: "Enquire" }, { i: 16, n: "Mint tote", p: "Enquire" }, { i: 12, n: "Tan slingback", p: "Enquire" },
  { i: 23, n: "Oat cardigan", p: "Enquire" }, { i: 14, n: "Ruby heels", p: "Enquire" }, { i: 17, n: "Grey carryall", p: "Enquire" },
  { i: 13, n: "Day sneaker", p: "Enquire" }, { i: 18, n: "Mini bag", p: "Enquire" }, { i: 20, n: "Oxford", p: "Enquire" },
];

export function FashionSite({ site }: { site: WorkSite }) {
  const [m, setM] = useState(0);
  const [look, setLook] = useState(0);
  const [hover, setHover] = useState(2);
  useEffect(() => { const id = setInterval(() => setM((x) => (x + 1) % MOODS.length), 3600); return () => clearInterval(id); }, []);
  const mood = MOODS[m];
  const order = PRODUCTS.map((_, k) => PRODUCTS[(k + m * 2) % PRODUCTS.length]);

  const cats = [
    { n: "Co-ords", i: 0, c: "#dcebc9" }, { n: "Knitwear", i: 15, c: "#fbe6b3" }, { n: "Tailoring", i: 2, c: "#dcd7f5" },
    { n: "Occasion", i: 5, c: "#f8d3d9" }, { n: "Shoes & bags", i: 14, c: "#fbd9c4" },
  ];
  const looks = [
    { n: "Lilac", bg: "#dcd7f5", txt: "Soft lavender tailoring, an easy silk top and a slingback to finish.", model: 8, items: [{ i: 23, n: "Relaxed blazer", p: "Enquire" }, { i: 15, n: "Silk shell top", p: "Enquire" }, { i: 12, n: "Tan slingback", p: "Enquire" }] },
    { n: "Gulab", bg: "#f8d3d9", txt: "Rose-pink co-ord in breathable cotton, with a mini bag for evenings out.", model: 3, items: [{ i: 15, n: "Pink co-ord set", p: "Enquire" }, { i: 18, n: "Mini bag", p: "Enquire" }, { i: 14, n: "Ruby heels", p: "Enquire" }] },
    { n: "Pista", bg: "#dcebc9", txt: "Mint layers for warm days: an oversized shirt, wide trousers and a tote.", model: 4, items: [{ i: 16, n: "Mint tote", p: "Enquire" }, { i: 23, n: "Linen overshirt", p: "Enquire" }, { i: 13, n: "Day sneaker", p: "Enquire" }] },
  ];
  const L = looks[look];

  return (
    <div className="min-h-screen bg-[#f7f3ee] text-[#151515]" style={{ fontFamily: F }}>
      {/* Nav */}
      <header className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-[1120px] items-center justify-between rounded-full border border-white/60 bg-white/55 py-2 pl-6 pr-2 backdrop-blur-xl md:inset-x-6">
        <a href="#" className="text-[22px] font-extrabold tracking-[-0.06em]">vastra</a>
        <nav className="hidden gap-8 text-[14px] text-black/60 md:flex">{["Shop", "New in", "Looks", "Story"].map((l) => <a key={l} href={`#${l.split(" ")[0].toLowerCase()}`} className="hover:text-black">{l}</a>)}</nav>
        <div className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-full bg-white"><Search className="size-4" /></span><a href="#shop" className="flex items-center gap-2 rounded-full bg-[#151515] py-1.5 pl-4 pr-1.5 text-[13px] text-white">Bag <span className="grid size-6 place-items-center rounded-full text-[11px] text-black" style={{ background: mood.deep }}>0</span></a></div>
      </header>

      {/* Hero: a board of pieces on a changing colour */}
      <section className="relative h-screen min-h-[720px] overflow-hidden transition-colors duration-1000" style={{ background: `radial-gradient(ellipse at center, ${mood.bg} 0%, ${mood.bg} 40%, ${mood.deep}55 100%)` }}>
        <div className="pointer-events-none absolute inset-x-0 top-[40%] -translate-y-1/2 text-center opacity-[.14]"><p key={mood.n} className="w-up whitespace-nowrap text-[clamp(120px,22vw,360px)] font-extrabold tracking-[-0.07em]" style={{ color: mood.ink }}>{mood.n}</p></div>
        <div className="absolute inset-x-0 top-[13%] mx-auto grid max-w-[1300px] grid-cols-3 gap-y-4 px-4 md:grid-cols-9">
          {[0, 1].flatMap((r) => order.map((_, k) => order[(k + r * 4) % order.length])).map((x, kk) => {
            const k = kk % 9;
            const center = k >= 3 && k <= 5;
            return (
              <div key={kk + x.n} className={`relative flex-col items-center ${center ? "flex" : "hidden md:flex"}`}>
                <img src={P(site, x.i, 500)} alt={x.n} className="h-[150px] w-full object-contain mix-blend-multiply transition-all duration-1000 md:h-[170px]"
                  style={{ filter: center ? "none" : "blur(2.5px)", opacity: center ? 1 : 0.45, transform: center ? "scale(1.15)" : "scale(.9)" }} />
                {center && <span key={mood.n + kk} className="w-pop absolute -bottom-2 rounded-full bg-white/80 px-3 py-1 text-[12px] shadow-sm backdrop-blur" style={{ animationDelay: `${k * 120}ms` }}>{x.n} <b>{x.p}</b></span>}
              </div>
            );
          })}
        </div>
        <div className="absolute inset-x-0 bottom-8 mx-auto flex max-w-[1120px] flex-wrap items-end justify-between gap-6 px-6">
          <h1 className="max-w-[640px] text-[clamp(34px,4.2vw,62px)] font-bold leading-[.95] tracking-[-0.05em]" style={{ color: mood.ink, transition: "color 1s" }}>Indian wear in sorbet colours.</h1>
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">{MOODS.map((x, i) => <button key={x.n} onClick={() => setM(i)} aria-label={x.n} className="size-5 rounded-full border-2 border-white transition" style={{ background: x.deep, transform: i === m ? "scale(1.25)" : "none" }} />)}</div>
            <a href="#shop" className="flex items-center gap-2 rounded-full bg-[#151515] px-6 py-3.5 text-[14px] text-white">Shop the drop <ArrowRight className="size-4" /></a>
          </div>
        </div>
      </section>

      {/* Categories: columns that open on hover */}
      <section id="shop" className="mx-auto max-w-[1180px] px-4 py-24">
        <Reveal><h2 className="text-[clamp(40px,5.4vw,80px)] font-bold tracking-[-0.055em]">Pick a mood</h2></Reveal>
        <div className="mt-10 flex h-[460px] gap-3">
          {cats.map((c, i) => (
            <div key={c.n} onMouseEnter={() => setHover(i)} className="relative flex cursor-pointer overflow-hidden rounded-[22px] transition-all duration-700 ease-[cubic-bezier(.2,.75,.2,1)]" style={{ background: c.c, flexGrow: hover === i ? 3.2 : 1, flexBasis: 0 }}>
              <img src={P(site, c.i, 800)} alt="" className="absolute inset-0 size-full object-cover transition-opacity duration-700" style={{ opacity: hover === i ? 1 : 0.0 }} />
              <img src={P(site, c.i, 500)} alt="" className="absolute inset-x-0 top-10 mx-auto h-[55%] w-[80%] object-cover mix-blend-multiply transition-opacity duration-500" style={{ opacity: hover === i ? 0 : 0.9, borderRadius: 16 }} />
              <span className="absolute bottom-5 left-5 origin-bottom-left text-[20px] font-semibold transition-transform duration-700" style={{ transform: hover === i ? "none" : "rotate(-90deg) translateY(100%)", color: hover === i ? "#fff" : "#151515", textShadow: hover === i ? "0 2px 12px rgba(0,0,0,.35)" : undefined, whiteSpace: "nowrap" }}>{c.n}</span>
              {hover === i && <span className="w-pop absolute bottom-5 right-5 rounded-full bg-white/85 px-3 py-1 text-[12px]">12 pieces</span>}
            </div>
          ))}
        </div>
      </section>

      {/* Shop the look */}
      <section id="looks" className="mx-auto max-w-[1180px] px-4 pb-24">
        <Reveal className="flex flex-wrap items-end justify-between gap-6"><h2 className="text-[clamp(40px,5.4vw,80px)] font-bold tracking-[-0.055em]">Shop the look</h2>
          <div className="flex gap-2">{looks.map((x, i) => <button key={x.n} onClick={() => setLook(i)} className="rounded-full px-5 py-2 text-[14px] font-medium transition" style={{ background: look === i ? "#151515" : x.bg, color: look === i ? "#fff" : "#151515" }}>{x.n}</button>)}</div>
        </Reveal>
        <div className="mt-8 grid gap-6 rounded-[30px] p-5 transition-colors duration-700 md:grid-cols-[.9fr_1.1fr] md:p-7" style={{ background: L.bg }}>
          <div key={L.n} className="w-up h-[520px] overflow-hidden rounded-[22px]"><img src={P(site, L.model, 1000)} alt="" className="size-full object-cover" /></div>
          <div className="flex flex-col justify-center">
            <h3 key={L.n + "t"} className="w-up text-[clamp(46px,5.6vw,86px)] font-bold leading-none tracking-[-0.06em]">{L.n}</h3>
            <p className="mt-4 max-w-[420px] text-[16px] text-black/60">{L.txt}</p>
            <div className="mt-8 space-y-3">
              {L.items.map((it, k) => (
                <div key={L.n + it.n} className="w-up flex items-center gap-4 rounded-[16px] bg-white/70 p-3 pr-5" style={{ animationDelay: `${k * 90}ms` }}>
                  <img src={P(site, it.i, 200)} alt="" className="size-14 rounded-[10px] bg-white object-contain mix-blend-multiply" />
                  <span className="flex-1 text-[15px] font-medium">{it.n}</span><span className="text-[15px]">{it.p}</span>
                </div>
              ))}
            </div>
            <a href="#" className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-[#151515] px-6 py-3.5 text-[14px] text-white">Add the look to bag <ArrowRight className="size-4" /></a>
          </div>
        </div>
      </section>

      {/* New in */}
      <section id="new" className="mx-auto max-w-[1180px] px-4 pb-24">
        <Reveal><h2 className="text-[clamp(40px,5.4vw,80px)] font-bold tracking-[-0.055em]">New in</h2></Reveal>
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {site.items.map((it, i) => (
            <Reveal key={it.name} delay={i * 90} className="group">
              <div className="relative h-[360px] overflow-hidden rounded-[22px]" style={{ background: MOODS[i % 4].bg }}>
                <img src={P(site, it.photo, 700)} alt="" className="size-full object-cover transition duration-700 group-hover:scale-105" />
                <span className="absolute left-3 top-3 rounded-full bg-white/85 px-3 py-1 text-[12px]">{["Just dropped", "Bestseller", "Few left", "New colour"][i]}</span>
              </div>
              <div className="mt-3 flex justify-between text-[15px]"><span className="font-medium">{it.name}</span><span className="text-black/60">{it.price}</span></div>
            </Reveal>
          ))}
        </div>
      </section>

      <div className="bg-[#151515] py-5 text-white"><Marquee seconds={28}>{["Made in Delhi", "Small batches", "Free returns", "Cash on delivery", "Custom fits", "New colours every month"].map((w, i) => <span key={w} className="mx-7 flex items-center gap-7 text-[24px] font-semibold tracking-[-0.03em]">{w}<span className="size-3 rounded-full" style={{ background: MOODS[i % 4].deep }} /></span>)}</Marquee></div>

      {/* Story + reels */}
      <section id="story" className="mx-auto max-w-[1180px] px-4 py-24">
        <Reveal className="grid gap-8 md:grid-cols-2"><h2 className="text-[clamp(40px,5.4vw,80px)] font-bold leading-[.95] tracking-[-0.055em]">{site.about.title}.</h2><p className="self-end text-[17px] leading-relaxed text-black/60">{site.about.text}</p></Reveal>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">{site.reels.map((r, i) => <Reveal key={i} delay={i * 100}><ReelAd site={site} reel={r} /></Reveal>)}</div>
      </section>

      <footer className="px-4 pb-24 pt-6">
        <div className="mx-auto max-w-[1180px] rounded-[30px] p-8 md:p-12" style={{ background: mood.bg, transition: "background 1s" }}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div><p className="text-[clamp(30px,3.4vw,50px)] font-bold tracking-[-0.05em]">First dibs on every drop.</p><p className="mt-2 text-black/60">Join 18,000 people who hear about new colours first.</p></div>
            <div className="flex w-full max-w-[420px] rounded-full bg-white p-1.5"><span className="flex-1 px-4 py-2.5 text-[14px] text-black/40">your@email.com</span><a href="#" className="rounded-full bg-[#151515] px-5 py-2.5 text-[14px] text-white">Join</a></div>
          </div>
          <p className="mt-14 text-[clamp(90px,20vw,300px)] font-extrabold leading-[.78] tracking-[-0.08em]">vastra</p>
          <div className="mt-8 flex flex-wrap justify-between gap-4 text-[13px] text-black/55"><span>{site.contact.address} · {site.contact.hours}</span><span>Sample website made with Vibly · Photos & video: Pexels</span></div>
        </div>
      </footer>
      <SampleBadge site={site} />
    </div>
  );
}
