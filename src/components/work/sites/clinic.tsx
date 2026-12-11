"use client";
/* eslint-disable @next/next/no-img-element */
import { ArrowUpRight, Plus } from "lucide-react";
import type { WorkSite } from "@/content/work";
import { ReelAd } from "../media";
import { CountUp, P, Reveal, SampleBadge, useClock, Words } from "../kit";

const F = "var(--w-geist)";
const M = "var(--w-mono)";
const DARK = "#131417";
const LIGHT = "#e7e8ea";
const BLUE = "#1c4a78";

const Mono = ({ children, className = "", style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) => <span className={`text-[11px] uppercase tracking-[0.14em] ${className}`} style={{ fontFamily: M, ...style }}>{children}</span>;
const Corner = ({ c }: { c: string }) => <span className={`absolute size-4 border-white/40 ${c}`} />;

export function ClinicSite({ site }: { site: WorkSite }) {
  const { now, hm, hms } = useClock();
  const h = now ? Number(hms.slice(0, 2)) : 10;
  const isOpen = h >= 8 && h < 21;
  const sec = now ? now.getSeconds() : 0;

  const depts = [
    { t: "General medicine", d: "Fevers, infections, BP, thyroid and everyday care for the whole family.", p: 9 },
    { t: "Heart & BP", d: "ECG, BP tracking and cardiac risk checks with clear next steps.", p: 11 },
    { t: "Diabetes care", d: "Sugar, HbA1c and diet plans, reviewed every three months.", p: 7 },
    { t: "Elder care", d: "Home visits, mobility support and medicine reviews for parents.", p: 12 },
    { t: "Diagnostics", d: "Blood tests and scans in-house, reports on WhatsApp in 24 hours.", p: 8 },
    { t: "Physiotherapy", d: "Back, knee and post-surgery rehab with a weekly plan.", p: 13 },
  ];
  const doctors = [
    { n: "Dr. Kavya Mehta", r: "Family physician · 14 yrs", p: 10 },
    { n: "Dr. Arjun Rao", r: "Internal medicine · 11 yrs", p: 9 },
    { n: "Dr. Neel Joshi", r: "Pathology & diagnostics · 9 yrs", p: 8 },
  ];
  const packs = [
    { t: "Essential", p: "Enquire", d: ["CBC, sugar, lipid profile", "Thyroid (TSH)", "Doctor consult"] },
    { t: "Full body", p: "Enquire", d: ["60+ tests incl. liver, kidney", "Vitamin D & B12", "ECG + doctor review", "Diet plan"], hot: true },
    { t: "Senior care", p: "Enquire", d: ["Full body + cardiac markers", "Bone & joint panel", "Home sample pickup", "Follow-up call"] },
  ];

  return (
    <div className="min-h-screen" style={{ fontFamily: F, background: LIGHT, color: DARK }}>
      {/* Nav */}
      <header className="sticky top-0 z-50 text-white/80" style={{ background: DARK }}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center px-5 py-3">
          <nav className="hidden gap-6 md:flex">{["Departments", "Doctors", "Packages", "Videos"].map((l) => <a key={l} href={`#${l.toLowerCase()}`} className="hover:text-white"><Mono>{l}</Mono></a>)}</nav>
          <a href="#" className="flex items-center gap-2 text-white"><span className="grid size-5 place-items-center rounded-[5px] bg-white text-[#131417]"><Plus className="size-3.5" strokeWidth={3} /></span><span className="text-[15px] font-medium tracking-[0.22em]">SUNRISE</span></a>
          <div className="flex items-center justify-end gap-6"><a href="#visit" className="hidden md:block"><Mono>Locations</Mono></a><a href="#book" className="rounded-[6px] bg-white px-3.5 py-2 text-[#131417]"><Mono className="font-medium">● Book appointment</Mono></a></div>
        </div>
      </header>

      {/* Hero card */}
      <section className="p-2 md:p-3" style={{ background: DARK }}>
        <div className="relative overflow-hidden rounded-[18px] border border-white/[.08] px-5 pb-10 pt-20 text-center text-white md:pb-14 md:pt-24" style={{ background: "#0d0e10" }}>
          <div className="pointer-events-none absolute inset-0 opacity-[.18]" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.5) 1px, transparent 1px)", backgroundSize: "22px 22px", maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)" }} />
          <div className="pointer-events-none absolute left-1/2 top-[30%] h-[460px] w-[760px] -translate-x-1/2 rounded-full blur-[120px]" style={{ background: "rgba(80,140,210,.22)" }} />
          <div className="relative">
            <p className="w-up mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.06] px-4 py-1.5 text-[13px] text-white/85">● Same-day appointments this week · reports on WhatsApp</p>
            <div className="w-up mt-6" style={{ animationDelay: ".1s" }}><Mono className="text-white/70"><span style={{ color: "#6fb6ff", animation: "w-blink 1.4s infinite" }}>●</span> Kind doctors. Clear answers.</Mono></div>
            <div className="relative mx-auto mt-8 max-w-[880px] px-8 py-6">
              <Corner c="left-0 top-0 border-l border-t" /><Corner c="right-0 top-0 border-r border-t" /><Corner c="bottom-0 left-0 border-b border-l" /><Corner c="bottom-0 right-0 border-b border-r" />
              <h1 className="text-[clamp(42px,6.2vw,92px)] font-light leading-[1.02] tracking-[-0.045em]"><Words text="Family healthcare" delay={150} /><br /><Words text="that takes time for you." delay={400} /></h1>
            </div>
            <p className="w-up mx-auto mt-6 max-w-[620px] text-[16px] leading-relaxed text-white/65" style={{ animationDelay: ".7s" }}>{site.intro} The same doctor every visit, honest prices, and a call-back with every result.</p>
            <div className="w-up mt-8 flex flex-wrap justify-center gap-3" style={{ animationDelay: ".85s" }}>
              <a href="#book" className="rounded-[6px] bg-white px-4 py-3 text-[#131417]"><Mono className="font-medium">● Book an appointment</Mono></a>
              <a href="#departments" className="rounded-[6px] border border-white/20 px-4 py-3 text-white"><Mono>● Explore departments</Mono></a>
            </div>
            <div className="mx-auto mt-14 grid max-w-[900px] grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-white/10 bg-white/10 md:grid-cols-4">
              {[["15", "Years in Pune"], ["30", "Min. average wait"], ["24h", "Report turnaround"], ["4.9", "Google rating"]].map(([n, l], i) => (
                <Reveal key={l} delay={900 + i * 100} className="bg-[#0d0e10] px-4 py-5 text-left">
                  <CountUp value={n} className="block text-[30px] font-light tracking-[-0.03em]" /><Mono className="text-white/50">{l}</Mono>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Approach */}
      <section className="mx-auto grid max-w-[1180px] items-center gap-12 px-5 py-24 md:grid-cols-2">
        <Reveal scale={0.96} className="relative h-[560px] overflow-hidden rounded-[14px]">
          <img src={P(site, 0, 1400)} alt="" className="size-full object-cover" />
          <span className="absolute bottom-4 left-4 rounded-[6px] bg-[#131417]/85 px-3 py-2 text-white backdrop-blur"><Mono>● 01 // Our approach</Mono></span>
        </Reveal>
        <Reveal delay={150}>
          <Mono style={{ color: BLUE }}>● Our approach</Mono>
          <h2 className="mt-5 text-[clamp(36px,4vw,58px)] font-light leading-[1.04] tracking-[-0.04em]">{site.about.title}.</h2>
          <p className="mt-6 max-w-[480px] text-[16px] leading-relaxed text-black/60">{site.about.text}</p>
          <a href="#doctors" className="mt-8 inline-block rounded-[6px] border border-black/15 px-4 py-3"><Mono>● Meet the doctors</Mono></a>
        </Reveal>
      </section>

      {/* Standards + live clock */}
      <section className="px-5 py-24 text-white" style={{ background: DARK }}>
        <div className="mx-auto grid max-w-[1180px] items-center gap-12 md:grid-cols-[1.2fr_1fr]">
          <Reveal>
            <Mono className="text-white/60">● Our standards</Mono>
            <h2 className="mt-5 text-[clamp(36px,4vw,58px)] font-light leading-[1.04] tracking-[-0.04em]">Focused on the things that matter to patients.</h2>
            <p className="mt-6 max-w-[520px] text-[16px] leading-relaxed text-white/60">Every visit should feel unhurried and clear. We publish our wait times, check in on every report and review patient feedback every month.</p>
          </Reveal>
          <Reveal delay={200} className="relative mx-auto grid size-[320px] place-items-center">
            <svg viewBox="0 0 200 200" className="absolute inset-0 size-full -rotate-90">
              <circle cx="100" cy="100" r="94" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="1" />
              <circle cx="100" cy="100" r="94" fill="none" stroke="#6fb6ff" strokeWidth="1.5" strokeLinecap="round" strokeDasharray={`${(sec / 60) * 590} 590`} style={{ transition: "stroke-dasharray 1s linear" }} />
            </svg>
            <div className="text-center">
              <p className="text-[64px] font-light tracking-[0.04em]" style={{ fontFamily: M }}>{hm}</p>
              <Mono className="text-white/55">Pune · local time</Mono>
              <p className="mt-3"><Mono style={{ color: isOpen ? "#7ee0a8" : "#ffb86b" }}>● {isOpen ? "Open now · till 9 pm" : "Closed · opens 8 am"}</Mono></p>
            </div>
          </Reveal>
        </div>
        <div className="mx-auto mt-16 grid max-w-[1180px] gap-4 md:grid-cols-3">
          {[["Patients first", "Every visit is unhurried: at least 15 minutes with your doctor, never rushed."], ["Clear standards", "The same protocols across our clinics, from booking to follow-up call."], ["Always improving", "Patient feedback is read every month and changes how we work."]].map(([t, d], i) => (
            <Reveal key={t} delay={i * 120} className="rounded-[12px] border-t border-white/20 bg-white/[.04] p-6">
              <Mono className="text-white/45">0{i + 1} {"//"}</Mono><h3 className="mt-3 text-[22px] font-light tracking-[-0.02em]">{t}</h3><p className="mt-3 text-[14.5px] leading-relaxed text-white/55">{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Departments */}
      <section id="departments" className="mx-auto max-w-[1180px] px-5 py-24">
        <Reveal className="flex flex-wrap items-end justify-between gap-6"><div><Mono style={{ color: BLUE }}>● Departments</Mono><h2 className="mt-5 text-[clamp(36px,4vw,58px)] font-light tracking-[-0.04em]">Care for every stage of life.</h2></div><p className="max-w-[360px] text-[15px] text-black/55">Six departments under one roof, all sharing one record of your health.</p></Reveal>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {depts.map((d, i) => (
            <Reveal key={d.t} delay={(i % 3) * 110} className="group overflow-hidden rounded-[12px] text-white" style={{ background: BLUE }}>
              <div className="p-6"><Mono className="text-white/55">0{i + 1} {"//"}</Mono><h3 className="mt-3 text-[26px] font-light tracking-[-0.03em]">{d.t}</h3><p className="mt-2 text-[13px] leading-relaxed text-white/70" style={{ fontFamily: M }}>{d.d}</p></div>
              <div className="relative h-[200px] overflow-hidden">
                <img src={P(site, d.p, 800)} alt="" className="size-full object-cover grayscale transition duration-700 group-hover:scale-105 group-hover:grayscale-0" />
                <div className="absolute inset-0 mix-blend-multiply transition duration-700 group-hover:opacity-0" style={{ background: BLUE }} />
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Doctors */}
      <section id="doctors" className="mx-auto max-w-[1180px] px-5 pb-24">
        <Reveal><Mono style={{ color: BLUE }}>● Our doctors</Mono><h2 className="mt-5 text-[clamp(36px,4vw,58px)] font-light tracking-[-0.04em]">The same faces, every visit.</h2></Reveal>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {doctors.map((d, i) => (
            <Reveal key={d.n} delay={i * 120} className="group">
              <div className="h-[380px] overflow-hidden rounded-[12px] bg-[#d6d8db]"><img src={P(site, d.p, 900)} alt="" className="size-full object-cover grayscale transition duration-700 group-hover:grayscale-0" /></div>
              <p className="mt-4 text-[20px] font-light tracking-[-0.02em]">{d.n}</p><Mono className="text-black/50">{d.r}</Mono>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Packages */}
      <section id="packages" className="px-5 py-24 text-white" style={{ background: DARK }}>
        <div className="mx-auto max-w-[1180px]">
          <Reveal className="text-center"><Mono className="text-white/60">● Health packages</Mono><h2 className="mt-5 text-[clamp(36px,4vw,58px)] font-light tracking-[-0.04em]">Check-ups with honest prices.</h2></Reveal>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {packs.map((p, i) => (
              <Reveal key={p.t} delay={i * 120} className={`rounded-[14px] p-7 ${p.hot ? "bg-white text-[#131417]" : "border border-white/10 bg-white/[.03]"}`}>
                <Mono className={p.hot ? "text-black/50" : "text-white/50"}>{p.hot ? "● Most booked" : `0${i + 1} //`}</Mono>
                <h3 className="mt-4 text-[24px] font-light">{p.t}</h3><p className="mt-2 text-[44px] font-light tracking-[-0.04em]">{p.p}</p>
                <ul className="mt-6 space-y-2.5 text-[14px]">{p.d.map((x) => <li key={x} className={`flex gap-2 ${p.hot ? "text-black/70" : "text-white/65"}`}><Plus className="mt-0.5 size-3.5 shrink-0" />{x}</li>)}</ul>
                <a href="#book" className={`mt-8 block rounded-[6px] py-3 text-center ${p.hot ? "bg-[#131417] text-white" : "bg-white/10"}`}><Mono>Book package</Mono></a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Reels */}
      <section id="videos" className="mx-auto max-w-[1180px] px-5 py-24">
        <Reveal><Mono style={{ color: BLUE }}>● Health tips</Mono><h2 className="mt-5 text-[clamp(36px,4vw,58px)] font-light tracking-[-0.04em]">One-minute advice from our doctors.</h2></Reveal>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">{site.reels.map((r, i) => <Reveal key={i} delay={i * 100}><ReelAd site={site} reel={r} /></Reveal>)}</div>
      </section>

      {/* Booking */}
      <section id="book" className="px-2 pb-2 md:px-3 md:pb-3">
        <div className="grid gap-10 rounded-[18px] px-6 py-16 text-white md:grid-cols-2 md:px-14" style={{ background: BLUE }}>
          <Reveal>
            <Mono className="text-white/60">● Book a visit</Mono>
            <h2 className="mt-5 text-[clamp(36px,4vw,58px)] font-light leading-[1.04] tracking-[-0.04em]">See a doctor today.</h2>
            <p className="mt-5 max-w-[420px] text-[15px] text-white/70">“{site.quote.text}”</p><Mono className="mt-3 block text-white/50">{site.quote.who}</Mono>
          </Reveal>
          <Reveal delay={150} className="space-y-3">
            {["Your name", "Phone number"].map((l) => <div key={l} className="rounded-[8px] border border-white/20 bg-white/[.06] px-4 py-3.5 text-[15px] text-white/50">{l}</div>)}
            <div className="flex justify-between rounded-[8px] border border-white/20 bg-white/[.06] px-4 py-3.5 text-[15px] text-white/50">Department<span>General medicine ▾</span></div>
            <a href="#" className="flex items-center justify-center gap-2 rounded-[8px] bg-white py-4 text-[#131417]"><Mono className="font-medium">Request a slot</Mono><ArrowUpRight className="size-4" /></a>
            <Mono className="block text-white/50">Live · {hms} IST · we call back within 15 minutes</Mono>
          </Reveal>
        </div>
      </section>

      <footer id="visit" className="px-5 pb-24 pt-14 text-white/60" style={{ background: DARK }}>
        <div className="mx-auto grid max-w-[1180px] gap-8 md:grid-cols-4">
          <span className="flex items-center gap-2 text-white"><span className="grid size-5 place-items-center rounded-[5px] bg-white text-[#131417]"><Plus className="size-3.5" strokeWidth={3} /></span><span className="tracking-[0.22em]">SUNRISE</span></span>
          <div><Mono>Address</Mono><p className="mt-2 text-[14px]">{site.contact.address}</p></div>
          <div><Mono>Hours</Mono><p className="mt-2 text-[14px]">{site.contact.hours}</p></div>
          <div><Mono>Emergency</Mono><p className="mt-2 text-[14px]">{site.contact.phone}</p></div>
        </div>
        <p className="mx-auto mt-14 max-w-[1180px] text-[12px] text-white/35">Sample website made with Vibly · Photos & video: Pexels</p>
      </footer>
      <SampleBadge site={site} dark={false} />
    </div>
  );
}
