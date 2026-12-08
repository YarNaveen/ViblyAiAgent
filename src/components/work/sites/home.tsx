"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Plus } from "lucide-react";
import type { WorkSite } from "@/content/work";
import { ReelAd } from "../media";
import { CountUp, Marquee, P, Reveal, SampleBadge, ScrollWords, Words } from "../kit";

const F = "var(--w-onest)";
const ACC = "#e2553a";
const Dot = ({ c = ACC }: { c?: string }) => <span className="inline-block size-[6px] rounded-full" style={{ background: c }} />;
const Tag = ({ children }: { children: string }) => <p className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.12em] text-[#2b2b2b]"><Dot />[{children}]</p>;
const Btn = ({ children, dark = true, href = "#contact" }: { children: string; dark?: boolean; href?: string }) => (
  <a href={href} className={`group inline-flex items-center gap-2.5 rounded-full px-5 py-3 text-[14px] font-medium transition ${dark ? "bg-[#151515] text-white hover:bg-black" : "border border-black/10 bg-white text-[#151515] hover:border-black/30"}`}>
    <Dot c={dark ? ACC : ACC} />{children}
  </a>
);

export function HomeSite({ site }: { site: WorkSite }) {
  const [scrolled, setScrolled] = useState(false);
  const [q, setQ] = useState(0);
  const [open, setOpen] = useState(0);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    on();
    window.addEventListener("scroll", on, { passive: true });
    const id = setInterval(() => setQ((n) => (n + 1) % QUOTES.length), 5200);
    return () => { window.removeEventListener("scroll", on); clearInterval(id); };
  }, []);

  const rail = [0, 3, 9, 1, 11, 6, 4, 13, 2, 12, 7, 15];
  const services = [
    { t: "Living rooms", d: "Layered light, soft textures and storage that hides the clutter.", p: 2 },
    { t: "Modular kitchens", d: "Quartz tops, soft-close drawers and task lighting that works.", p: 9 },
    { t: "Bedrooms", d: "Quiet palettes, wardrobes that fit everything, blackout-ready.", p: 11 },
    { t: "Bathrooms", d: "Stone, brass and good drainage, done once and done right.", p: 13 },
    { t: "Kids' rooms", d: "Rooms that grow with them, from cot to study desk.", p: 12 },
    { t: "Full home", d: "Turnkey design and build: one team, one timeline, one bill.", p: 6 },
  ];
  const projects = [
    { t: "Sunlit 3 BHK, Gachibowli", s: "Full home", a: "1,850 sq ft", p: 0 },
    { t: "Calm kitchen refit", s: "Kitchen", a: "Villa, Kokapet", p: 10 },
    { t: "Reading-nook living room", s: "Living room", a: "Apartment, Kondapur", p: 7 },
    { t: "Soft-white master suite", s: "Bedroom", a: "Jubilee Hills", p: 4 },
  ];
  const steps = [
    ["Free home visit", "We measure, listen and photograph every room."],
    ["3D design", "See your home in 3D and change anything you like."],
    ["Build", "Our own carpenters and painters, one site manager."],
    ["Handover", "Deep clean, styling and a 10-year warranty."],
  ];
  const faqs = [
    ["How long does a full home take?", "Most 2–3 BHK homes are handed over in 40–50 days from design sign-off."],
    ["Can I see the design before you build?", "Yes. You get a 3D walkthrough of every room and can change finishes until you are happy."],
    ["Do you work with my budget?", "We plan three options at different prices for every room, so you choose where to spend."],
  ];

  return (
    <div className="min-h-screen bg-white text-[#151515]" style={{ fontFamily: F }}>
      {/* Nav */}
      <header className={`fixed inset-x-0 top-0 z-50 transition ${scrolled ? "border-b border-black/[.06] bg-white/85 backdrop-blur-md" : "bg-white"}`}>
        <div className="mx-auto flex max-w-[1320px] items-center justify-between px-6 py-4 md:px-10">
          <a href="#" className="text-[21px] font-semibold tracking-[-0.04em]">Nestwell<span style={{ color: ACC }}>.</span></a>
          <nav className="hidden gap-7 text-[14px] text-black/60 md:flex">
            {["Home", "Services", "Projects", "Process", "Reels", "Contact"].map((l, i) => <a key={l} href={`#${l.toLowerCase()}`} className={i === 0 ? "text-black" : "hover:text-black"}>{l}</a>)}
          </nav>
          <Btn>Book a free visit</Btn>
        </div>
      </header>

      {/* Hero */}
      <section className="px-6 pb-14 pt-40 text-center md:pt-44">
        <div className="w-up"><Tag>Calm homes, carefully made</Tag></div>
        <h1 className="mx-auto mt-6 max-w-[900px] text-[clamp(44px,6.4vw,86px)] font-medium leading-[1.02] tracking-[-0.045em]">
          <Words text="Interiors that feel" blur delay={120} /><br /><Words text="like a deep breath." blur delay={380} />
        </h1>
        <p className="w-up mx-auto mt-6 max-w-[600px] text-[17px] leading-[1.6] text-black/55" style={{ animationDelay: ".6s" }}>{site.intro} Pick a room or the whole home, and we take care of every detail.</p>
        <div className="w-up mt-8 flex flex-wrap justify-center gap-3" style={{ animationDelay: ".75s" }}><Btn>Book a free visit</Btn><Btn dark={false} href="#services">Explore our services</Btn></div>
        <div className="w-up mt-6 flex flex-wrap justify-center gap-5 text-[13px] text-black/50" style={{ animationDelay: ".9s" }}>
          {["Free 3D design", "Fixed quotes", "10-year warranty"].map((t) => <span key={t} className="flex items-center gap-1.5"><Check className="size-3.5" style={{ color: ACC }} />{t}</span>)}
        </div>
      </section>

      {/* Photo rail */}
      <section className="w-up" style={{ animationDelay: "1s" }}>
        <Marquee seconds={60}>
          {rail.map((p, i) => <img key={i} src={P(site, p, 900)} alt="" className={`mr-4 h-[300px] rounded-[22px] object-cover md:h-[380px] ${i % 3 === 1 ? "w-[260px]" : "w-[420px]"}`} />)}
        </Marquee>
      </section>

      {/* Stats */}
      <section className="mx-auto grid max-w-[1120px] grid-cols-2 gap-y-10 px-6 py-24 md:grid-cols-4">
        {[["1,200+", "Rooms designed"], ["98%", "Clients who refer us"], ["45", "Days, average handover"], ["10", "Year warranty"]].map(([n, l], i) => (
          <Reveal key={l} delay={i * 120} className="border-l border-black/10 pl-5">
            <CountUp value={n} className="block text-[clamp(40px,4.6vw,60px)] font-normal leading-none tracking-[-0.05em]" />
            <span className="mt-3 block text-[14px] text-black/50">{l}</span>
          </Reveal>
        ))}
      </section>

      {/* Difference */}
      <section id="about" className="mx-auto grid max-w-[1120px] items-center gap-10 px-6 pb-28 md:grid-cols-2">
        <Reveal><Tag>The Nestwell difference</Tag><h2 className="mt-5 text-[clamp(34px,3.8vw,52px)] font-medium leading-[1.06] tracking-[-0.04em]">{site.about.title}, not around a catalogue.</h2></Reveal>
        <div>
          <ScrollWords className="text-[19px] leading-[1.6] text-[#1d1d1d]" text={`${site.about.text} One designer stays with you from the first visit to the last cushion, and every quote is fixed before work begins.`} />
          <div className="mt-7"><Btn dark={false} href="#process">How we work</Btn></div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="bg-[#f4f3ef] px-6 py-28">
        <Reveal className="text-center"><Tag>Our services</Tag><h2 className="mt-5 text-[clamp(34px,4vw,56px)] font-medium tracking-[-0.04em]">The right design for every room.</h2>
          <p className="mx-auto mt-4 max-w-[560px] text-[17px] text-black/50">Start with one room or plan the whole home. Every service includes a 3D design and a fixed quote.</p></Reveal>
        <div className="mx-auto mt-14 grid max-w-[1120px] gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s, i) => (
            <Reveal key={s.t} delay={(i % 3) * 110} className="group rounded-[24px] bg-white p-3 transition hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(0,0,0,.25)]">
              <div className="h-[220px] overflow-hidden rounded-[18px]"><img src={P(site, s.p, 800)} alt="" className="size-full object-cover transition duration-700 group-hover:scale-[1.06]" /></div>
              <div className="px-3 pb-3 pt-5"><h3 className="text-[20px] font-medium tracking-[-0.02em]">{s.t}</h3><p className="mt-2 text-[14.5px] leading-relaxed text-black/50">{s.d}</p></div>
            </Reveal>
          ))}
        </div>
        <div className="mt-12 text-center"><Btn>Get a free quote</Btn></div>
      </section>

      {/* Projects */}
      <section id="projects" className="px-6 py-28">
        <Reveal className="text-center"><Tag>Recent projects</Tag><h2 className="mt-5 text-[clamp(34px,4vw,56px)] font-medium tracking-[-0.04em]">Homes we have finished lately.</h2></Reveal>
        <div className="mx-auto mt-14 grid max-w-[1120px] gap-5 md:grid-cols-2">
          {projects.map((p, i) => (
            <Reveal key={p.t} delay={(i % 2) * 140} scale={0.96} className="group relative h-[460px] overflow-hidden rounded-[26px]">
              <img src={P(site, p.p, 1200)} alt="" className="absolute inset-0 size-full object-cover transition duration-[1200ms] group-hover:scale-105" />
              <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(0,0,0,.35),transparent_45%)]" />
              <div className="absolute left-4 top-4 w-[260px] rounded-[18px] border border-white/25 bg-black/20 p-4 text-white backdrop-blur-xl">
                <p className="text-[19px] font-medium leading-tight">{p.t}</p>
                <dl className="mt-4 grid grid-cols-2 gap-y-2 border-t border-white/30 pt-3 text-[12.5px]"><dt className="opacity-75">Service</dt><dd>{p.s}</dd><dt className="opacity-75">Space</dt><dd>{p.a}</dd></dl>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Process */}
      <section id="process" className="mx-auto max-w-[1120px] px-6 pb-28">
        <Reveal><Tag>Process</Tag><h2 className="mt-5 max-w-[640px] text-[clamp(34px,4vw,56px)] font-medium leading-[1.05] tracking-[-0.04em]">Four steps from first visit to keys in hand.</h2></Reveal>
        <div className="mt-14 grid gap-5 md:grid-cols-4">
          {steps.map(([t, d], i) => (
            <Reveal key={t} delay={i * 140} className="relative rounded-[22px] border border-black/[.07] p-6">
              <span className="text-[13px] font-medium" style={{ color: ACC }}>0{i + 1}</span>
              <h3 className="mt-10 text-[20px] font-medium tracking-[-0.02em]">{t}</h3><p className="mt-2 text-[14.5px] leading-relaxed text-black/50">{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-[#f4f3ef] px-6 py-28 text-center">
        <Tag>Kind words</Tag>
        <div className="relative mx-auto mt-8 h-[230px] max-w-[880px] md:h-[190px]">
          {QUOTES.map((x, i) => (
            <figure key={i} className="absolute inset-0 transition-all duration-700" style={{ opacity: q === i ? 1 : 0, transform: q === i ? "none" : "translateY(16px)", filter: q === i ? "none" : "blur(6px)" }}>
              <blockquote className="text-[clamp(22px,2.6vw,34px)] font-normal leading-[1.3] tracking-[-0.025em]">“{x.t}”</blockquote>
              <figcaption className="mt-5 text-[14px] text-black/50">{x.w}</figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-4 flex justify-center gap-2">{QUOTES.map((_, i) => <button key={i} aria-label={`Quote ${i + 1}`} onClick={() => setQ(i)} className="h-1.5 rounded-full transition-all" style={{ width: q === i ? 28 : 8, background: q === i ? "#151515" : "rgba(0,0,0,.2)" }} />)}</div>
      </section>

      {/* Reels */}
      <section id="reels" className="mx-auto max-w-[1120px] px-6 py-28">
        <Reveal className="flex flex-wrap items-end justify-between gap-6"><div><Tag>On Instagram</Tag><h2 className="mt-5 text-[clamp(34px,4vw,56px)] font-medium tracking-[-0.04em]">Short tours of real homes.</h2></div><Btn dark={false} href="#contact">Follow @nestwell</Btn></Reveal>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">{site.reels.map((r, i) => <Reveal key={i} delay={i * 100}><ReelAd site={site} reel={r} /></Reveal>)}</div>
      </section>

      {/* FAQ */}
      <section className="mx-auto grid max-w-[1120px] gap-10 px-6 pb-28 md:grid-cols-[1fr_1.3fr]">
        <Reveal><Tag>FAQ</Tag><h2 className="mt-5 text-[clamp(34px,4vw,52px)] font-medium leading-[1.05] tracking-[-0.04em]">Questions, answered.</h2></Reveal>
        <div className="divide-y divide-black/10 border-y border-black/10">
          {faqs.map(([qq, a], i) => (
            <button key={qq} onClick={() => setOpen(open === i ? -1 : i)} className="block w-full py-6 text-left">
              <span className="flex items-center justify-between gap-6 text-[18px] font-medium tracking-[-0.02em]">{qq}<Plus className="size-5 shrink-0 transition" style={{ transform: open === i ? "rotate(45deg)" : "none" }} /></span>
              <span className="grid transition-all duration-500" style={{ gridTemplateRows: open === i ? "1fr" : "0fr" }}><span className="overflow-hidden"><span className="block pt-3 text-[15px] leading-relaxed text-black/55">{a}</span></span></span>
            </button>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section id="contact" className="px-4 pb-6 md:px-10">
        <Reveal scale={0.97} className="relative overflow-hidden rounded-[30px]">
          <img src={P(site, 6, 2000)} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-black/45" />
          <div className="relative px-6 py-32 text-center text-white">
            <p className="text-[12px] uppercase tracking-[0.14em] opacity-80">[Get started]</p>
            <h2 className="mx-auto mt-4 max-w-[700px] text-[clamp(36px,4.8vw,64px)] font-medium leading-[1.02] tracking-[-0.045em]">Ready for a home that feels like you?</h2>
            <p className="mx-auto mt-4 max-w-[480px] text-[16px] opacity-85">Tell us about your space. We will visit, measure and share ideas, free.</p>
            <a href="#contact" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-[14px] font-medium text-black">Book a free home visit<ArrowRight className="size-4" /></a>
          </div>
        </Reveal>
      </section>

      <footer className="mx-auto max-w-[1320px] px-6 pb-24 pt-16 md:px-10">
        <div className="grid gap-10 text-[14px] text-black/55 md:grid-cols-4">
          <p className="max-w-[260px]">Interior design and build for apartments and villas in {site.city}.</p>
          <div><p className="text-black">Visit</p><p className="mt-2">{site.contact.address}</p></div>
          <div><p className="text-black">Hours</p><p className="mt-2">{site.contact.hours}</p></div>
          <div><p className="text-black">Talk to us</p><p className="mt-2">{site.contact.phone}</p><a href="#" className="mt-1 inline-flex items-center gap-1 text-black">Instagram<ArrowUpRight className="size-3.5" /></a></div>
        </div>
        <p className="mt-16 select-none text-[clamp(80px,17vw,250px)] font-semibold leading-[.8] tracking-[-0.07em]">Nestwell<span style={{ color: ACC }}>.</span></p>
        <p className="mt-6 text-[12px] text-black/40">Sample website made with Vibly · Photos & video: Pexels</p>
      </footer>
      <SampleBadge site={site} />
    </div>
  );
}

const QUOTES = [
  { t: "They listened more than they talked. Our 3 BHK finally feels like us, and it was ready a week early.", w: "Priya & Karthik · Gachibowli" },
  { t: "The 3D walkthrough meant zero surprises. What we saw is exactly what we live in today.", w: "Farhan Q. · Kondapur" },
  { t: "One site manager, one bill, no chasing carpenters. I would do it again tomorrow.", w: "Lakshmi V. · Jubilee Hills" },
];
