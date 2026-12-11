"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import type { WorkSite } from "@/content/work";
import { ReelAd } from "../media";
import { Parallax, P, Reveal, SampleBadge, useInView, useScrollY, Words } from "../kit";

const F = "var(--w-tight)";
const BROWN = "#4a3527";
const TAUPE = "#7b6a5c";
const BG = "#f5f3ef";

function Cat({ word, img, round, i }: { word: string; img?: string; round?: boolean; i: number }) {
  const [ref, on] = useInView<HTMLDivElement>(0.4);
  return (
    <div ref={ref} className="group flex items-center justify-center gap-[0.25em] text-[clamp(52px,8.6vw,132px)] font-light leading-[1.02] tracking-[-0.055em] transition-colors duration-500 hover:text-[#3a2a1f]"
      style={{ color: TAUPE, opacity: on ? 1 : 0.15, transform: on ? "none" : "translateY(40px)", transition: `opacity 1s ${i * 60}ms, transform 1s ${i * 60}ms cubic-bezier(.2,.75,.2,1), color .4s` }}>
      {img && round && <img src={img} alt="" className="size-[0.8em] rounded-full object-cover transition duration-700 group-hover:rotate-12" />}
      <span>{word}</span>
      {img && !round && <img src={img} alt="" className="h-[0.75em] w-[1.35em] rounded-[0.14em] object-cover transition duration-700 group-hover:w-[1.7em]" />}
    </div>
  );
}

export function FurnitureSite({ site }: { site: WorkSite }) {
  const y = useScrollY();
  const solid = typeof window !== "undefined" && y > window.innerHeight * 0.7;

  // Sketch-to-piece: highlight the step whose photo is in view
  const [step, setStep] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.i)); }), { rootMargin: "-45% 0px -45% 0px" });
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  const products = [
    { n: "Kora dining chair", p: 3, price: "Enquire", h: "h-[420px]" },
    { n: "Ember armchair", p: 5, price: "Enquire", h: "h-[520px]" },
    { n: "Weave lounge pair", p: 4, price: "Enquire", h: "h-[420px]" },
    { n: "Bentwood café chair", p: 7, price: "Enquire", h: "h-[340px]" },
    { n: "Ash studio chair", p: 8, price: "Enquire", h: "h-[340px]" },
    { n: "Tide dining table", p: 11, price: "Enquire", h: "h-[340px]" },
  ];
  const steps = [
    { t: "Sketch", d: "Every piece starts on paper in our Koramangala studio, drawn around how people actually sit, eat and lounge.", p: 9 },
    { t: "Select the wood", d: "We pick seasoned teak, ash and sheesham board by board, matching grain so a set looks like it grew together.", p: 12 },
    { t: "Join by hand", d: "Mortise and tenon, dowels and glue. No staples, no particle board, nothing that wobbles in five years.", p: 13 },
    { t: "Oil and deliver", d: "Six coats of natural oil, a final inspection and free delivery with assembly anywhere in Bengaluru.", p: 14 },
  ];
  const name = "Oak&Ember";

  return (
    <div className="min-h-screen" style={{ fontFamily: F, background: BG, color: "#2b211a" }}>
      {/* Floating header once past the hero */}
      <header className="fixed inset-x-0 top-0 z-50 transition-transform duration-500" style={{ transform: solid ? "none" : "translateY(-100%)", background: BROWN }}>
        <div className="flex items-center justify-between px-6 py-3.5 text-[14px] text-[#efe6dc] md:px-10">
          <span className="flex items-center gap-2">Oak & Ember studio <span className="grid grid-cols-2 gap-[2px]">{[0, 1, 2, 3].map((k) => <i key={k} className="size-[3px] bg-current" />)}</span></span>
          <a href="#contact" className="flex items-center gap-3 rounded-full border border-current/40 px-4 py-1.5">Get in touch <ArrowRight className="size-4" /></a>
        </div>
      </header>

      {/* Hero */}
      <section className="relative h-screen min-h-[680px] overflow-hidden text-white">
        <div className="absolute inset-0" style={{ transform: `translateY(${Math.min(y, 1400) * 0.25}px)` }}><img src={P(site, 0, 2400)} alt="" className="hero-zoom size-full object-cover" /></div>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(30,20,12,.35),rgba(30,20,12,.05)_45%,rgba(30,20,12,.45))]" />
        <div className="relative grid h-full grid-rows-[auto_1fr_auto] px-6 py-6 md:px-10">
          <div className="grid grid-cols-2 gap-6 text-[14px] md:grid-cols-[1fr_1fr_1.4fr_auto]">
            <span className="w-up flex items-center gap-2">Oak & Ember studio <span className="grid grid-cols-2 gap-[2px]">{[0, 1, 2, 3].map((k) => <i key={k} className="size-[3px] bg-white" />)}</span></span>
            <span className="w-up hidden leading-snug opacity-90 md:block" style={{ animationDelay: ".15s" }}>80 Feet Road, Koramangala<br />Bengaluru 560034, India</span>
            <p className="w-up hidden text-[clamp(18px,1.7vw,24px)] leading-[1.15] tracking-[-0.02em] md:block" style={{ animationDelay: ".3s" }}>We don&apos;t make throwaway furniture. We make chairs your grandchildren will argue over.</p>
            <a href="#contact" className="w-up flex items-center gap-3 justify-self-end rounded-full border border-white/50 px-4 py-2 text-[14px] backdrop-blur-sm transition hover:bg-white hover:text-black" style={{ animationDelay: ".45s" }}>Get in touch <ArrowRight className="size-4" /></a>
          </div>
          <div className="flex items-center justify-end">
            <div className="w-up hidden w-[440px] border-t border-white/40 pt-4 md:block" style={{ animationDelay: ".7s" }}>
              <div className="flex items-start justify-between gap-6">
                <div><p className="text-[22px] tracking-[-0.02em]">Meet the Ember armchair</p><a href="#pieces" className="mt-16 inline-block text-[13px] opacity-90 hover:opacity-100">View the piece</a></div>
                <img src={P(site, 5, 400)} alt="" className="size-[118px] rounded-[10px] object-cover" />
              </div>
            </div>
          </div>
          <div className="flex items-end justify-between gap-6">
            <h1 className="flex overflow-hidden text-[clamp(84px,17vw,280px)] font-light leading-[.78] tracking-[-0.07em]">
              {name.split("").map((c, i) => <span key={i} className="w-rise inline-block" style={{ animationDelay: `${0.25 + i * 0.05}s` }}>{c}</span>)}
            </h1>
            <div className="hidden gap-10 pb-3 text-[13px] md:flex"><span>01</span><a href="#pieces">Our pieces</a><a href="#process">Workshop</a></div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="relative px-6 py-32 md:px-10">
        <div className="space-y-1">
          <Cat i={0} word="Lounge chairs" />
          <Cat i={1} word="Dining" img={P(site, 10, 500)} />
          <Cat i={2} word="Tables" img={P(site, 11, 500)} />
          <Cat i={3} word="Sideboards" img={P(site, 15, 300)} round />
          <Cat i={4} word="Beds & benches" />
        </div>
        <span className="absolute bottom-10 left-6 text-[13px] md:left-10" style={{ color: "#b0602f" }}>02</span>
      </section>

      {/* Products */}
      <section id="pieces" className="px-6 pb-24 md:px-10">
        <div className="grid items-end gap-x-5 gap-y-12 md:grid-cols-3">
          {products.map((x, i) => (
            <Reveal key={x.n} delay={(i % 3) * 120} className="group">
              <div className={`${x.h} overflow-hidden bg-[#e9e5df]`}><img src={P(site, x.p, 900)} alt="" className="size-full object-cover transition duration-[1100ms] group-hover:scale-[1.05]" /></div>
              <div className="mt-3 flex justify-between text-[15px]"><span>{x.n}</span><span style={{ color: TAUPE }}>{x.price}</span></div>
            </Reveal>
          ))}
        </div>
        <div className="mt-16 flex items-center justify-between border-t border-black/10 pt-6 text-[15px]">
          <p>Every piece is made to order, in your size and finish.</p>
          <div className="flex gap-3"><ArrowLeft className="size-6 opacity-30" /><ArrowRight className="size-6" /></div>
        </div>
        <div className="mt-4 flex justify-between text-[13px]"><span style={{ color: "#b0602f" }}>03</span><a href="#contact">Order a piece</a></div>
      </section>

      {/* Full-bleed detail */}
      <section className="relative h-[90vh] min-h-[560px]">
        <Parallax src={P(site, 12, 2200)} amount={160} className="absolute inset-0" />
        <div className="absolute inset-0 bg-black/30" />
        <div className="relative flex h-full items-end px-6 pb-16 text-white md:px-10">
          <h2 className="max-w-[900px] text-[clamp(40px,5.8vw,92px)] font-light leading-[.98] tracking-[-0.05em]"><Words text="Oiled by hand. Six coats. Then one more." /></h2>
        </div>
      </section>

      {/* Sketch to piece */}
      <section id="process" className="grid gap-10 px-6 py-28 md:grid-cols-2 md:px-10">
        <div className="md:sticky md:top-24 md:h-[calc(100vh-8rem)]">
          <p className="text-[13px]" style={{ color: "#b0602f" }}>04 · From sketch to your home</p>
          <h2 className="mt-6 max-w-[520px] text-[clamp(38px,4.4vw,68px)] font-light leading-[1] tracking-[-0.05em]">How a chair gets made at Oak & Ember</h2>
          <ol className="mt-12 space-y-6">
            {steps.map((s, i) => (
              <li key={s.t} className="border-t pt-4 transition-all duration-500" style={{ borderColor: i === step ? "#2b211a" : "rgba(0,0,0,.1)", opacity: i === step ? 1 : 0.35 }}>
                <p className="flex gap-4 text-[22px] tracking-[-0.02em]"><span className="w-8 text-[14px] leading-[2]" style={{ color: TAUPE }}>0{i + 1}</span>{s.t}</p>
                <p className="ml-12 mt-2 max-w-[440px] overflow-hidden text-[15px] leading-relaxed transition-all duration-500" style={{ maxHeight: i === step ? 120 : 0, color: TAUPE }}>{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="space-y-5">
          {steps.map((s, i) => (
            <div key={s.t} ref={(el) => { stepRefs.current[i] = el; }} data-i={i} className="h-[80vh] min-h-[480px] overflow-hidden bg-[#e9e5df]">
              <Parallax src={P(site, s.p, 1400)} amount={90} className="size-full" />
            </div>
          ))}
        </div>
      </section>

      {/* Materials */}
      <section className="px-6 pb-28 md:px-10">
        <div className="grid gap-px overflow-hidden border-y border-black/10 md:grid-cols-3">
          {[["Teak", "Dense, oily and almost waterproof. Ages to a deep honey."], ["Ash", "Light, springy and pale. Perfect for chairs that get moved."], ["Cane", "Woven by a family in Channapatna. Breathes, flexes, lasts."]].map(([t, d], i) => (
            <Reveal key={t} delay={i * 120} className="py-10 md:px-8 md:first:pl-0">
              <p className="text-[clamp(40px,4vw,60px)] font-light tracking-[-0.05em]">{t}</p><p className="mt-3 max-w-[320px] text-[15px] leading-relaxed" style={{ color: TAUPE }}>{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Reels */}
      <section className="px-6 py-28 text-[#efe6dc] md:px-10" style={{ background: BROWN }}>
        <div className="flex flex-wrap items-end justify-between gap-6"><h2 className="max-w-[640px] text-[clamp(38px,4.6vw,72px)] font-light leading-[1] tracking-[-0.05em]">From the workshop floor</h2><p className="max-w-[340px] text-[15px] opacity-75">Short films of pieces being made, oiled and delivered. Follow along on Instagram.</p></div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">{site.reels.map((r, i) => <Reveal key={i} delay={i * 100}><ReelAd site={site} reel={r} /></Reveal>)}</div>
      </section>

      {/* Quote + contact */}
      <section id="contact" className="px-6 py-28 md:px-10">
        <Reveal><p className="max-w-[1100px] text-[clamp(30px,3.6vw,54px)] font-light leading-[1.12] tracking-[-0.04em]">“{site.quote.text}”</p><p className="mt-6 text-[14px]" style={{ color: TAUPE }}>{site.quote.who}</p></Reveal>
        <div className="mt-24 grid gap-8 border-t border-black/10 pt-10 text-[15px] md:grid-cols-4">
          <div><p style={{ color: TAUPE }}>Showroom</p><p className="mt-2">{site.contact.address}</p></div>
          <div><p style={{ color: TAUPE }}>Open</p><p className="mt-2">{site.contact.hours}</p></div>
          <div><p style={{ color: TAUPE }}>Call</p><p className="mt-2">{site.contact.phone}</p></div>
          <a href="#" className="flex items-center gap-2 md:justify-self-end">Book a showroom visit <ArrowUpRight className="size-4" /></a>
        </div>
      </section>
      <footer className="overflow-hidden px-6 pb-20 text-[#efe6dc] md:px-10" style={{ background: BROWN }}>
        <p className="pt-16 text-[clamp(84px,19vw,300px)] font-light leading-[.8] tracking-[-0.07em]">Oak&Ember</p>
        <div className="mt-8 flex flex-wrap justify-between gap-4 text-[13px] opacity-70"><span>Solid wood furniture · Made in Bengaluru</span><span>Sample website made with Vibly · Photos & video: Pexels</span></div>
      </footer>
      <SampleBadge site={site} />
    </div>
  );
}
