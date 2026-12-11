"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import type { WorkSite } from "@/content/work";
import { ReelAd } from "../media";
import { Marquee, P, Reveal, SampleBadge, useClock, useInView } from "../kit";

const FUN = "var(--w-bagel)";
const B = "var(--w-fredoka)";
const CHOC = "#3a2418";
const MOCHA = "#8c6a5a";
const BUTTER = "#fbe7a1";
const CREAM = "#fbf4e8";

const Sticker = ({ children, r = -4, bg = BUTTER, color = CHOC, className = "" }: { children: React.ReactNode; r?: number; bg?: string; color?: string; className?: string }) => (
  <span className={`inline-block rounded-full px-3 py-1 text-[13px] font-semibold ${className}`} style={{ background: bg, color, transform: `rotate(${r}deg)` }}>{children}</span>
);

function Wordmark() {
  const [ref, on] = useInView<HTMLDivElement>(0.3);
  return (
    <div ref={ref} className="flex justify-center overflow-hidden whitespace-nowrap text-[clamp(40px,9.5vw,170px)] leading-[.95]" style={{ fontFamily: FUN, color: BUTTER }}>
      {"Koki\u00a0Coffee\u00a0&\u00a0Co.".split("").map((c, i) => (
        <span key={i} className="inline-block" style={{ transform: on ? "none" : "translateY(90%) rotate(12deg)", opacity: on ? 1 : 0, transition: `transform .9s ${i * 55}ms cubic-bezier(.3,1.5,.4,1), opacity .5s ${i * 55}ms` }}>{c}</span>
      ))}
    </div>
  );
}

export function CafeSite({ site }: { site: WorkSite }) {
  const { now, hm } = useClock();
  const h = now ? Number(hm.slice(0, 2)) : 10;
  const open = h >= 7 && h < 22;
  const tabs = {
    coffee: [{ n: "flat white", p: "Enquire", i: 10 }, { n: "single-origin pour-over", p: "Enquire", i: 13 }, { n: "cortado", p: "Enquire", i: 11 }, { n: "filter kaapi, our way", p: "Enquire", i: 12 }],
    cold: [{ n: "iced latte", p: "Enquire", i: 6 }, { n: "cold brew tonic", p: "Enquire", i: 8 }, { n: "vanilla cold foam", p: "Enquire", i: 7 }, { n: "iced mocha", p: "Enquire", i: 9 }],
    bakes: [{ n: "butter croissant", p: "Enquire", i: 4 }, { n: "almond pain au choc", p: "Enquire", i: 14 }, { n: "banana bread slice", p: "Enquire", i: 15 }, { n: "cardamom bun", p: "Enquire", i: 16 }],
  };
  const [tab, setTab] = useState<keyof typeof tabs>("coffee");

  return (
    <div className="min-h-screen" style={{ fontFamily: B, background: MOCHA, color: CHOC }}>
      {/* Nav */}
      <header className="fixed inset-x-3 top-3 z-50 flex items-center justify-between rounded-[18px] px-4 py-2.5 text-[#f6e9d4] md:inset-x-6" style={{ background: CHOC }}>
        <a href="#" className="text-[24px] leading-none" style={{ fontFamily: FUN, color: BUTTER }}>Koki Coffee &amp; Co.</a>
        <nav className="hidden gap-7 text-[15px] font-medium md:flex">{["menu", "beans", "our story", "visit"].map((l) => <a key={l} href={`#${l.split(" ")[0]}`} className="hover:text-[#fbe7a1]">{l}</a>)}</nav>
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-full" style={{ background: BUTTER, color: CHOC }}><ShoppingBag className="size-4" /></span>
          <a href="#visit" className="flex items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-[14px] font-semibold" style={{ background: BUTTER, color: CHOC }}>book a table <span className="grid size-6 place-items-center rounded-full text-[#fbe7a1]" style={{ background: CHOC }}><ArrowRight className="size-3.5" /></span></a>
        </div>
      </header>

      {/* Hero */}
      <section className="relative h-screen min-h-[680px] overflow-hidden">
        <img src={P(site, 0, 2400)} alt="" className="hero-zoom absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(40,20,10,.25),transparent_40%,rgba(40,20,10,.75))]" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-8 px-5 pb-8 md:px-8">
          <h1 className="w-up max-w-[760px] text-[clamp(28px,3.4vw,50px)] font-semibold leading-[1.08] text-[#fdf3e2]" style={{ animationDelay: ".3s" }}>a neighbourhood coffee house for strong coffee, warm bakes and long, lazy chats. come as you are.</h1>
          <div className="flex items-end gap-4">
            <div className="w-pop relative grid size-[120px] place-items-center" style={{ animationDelay: ".7s" }}>
              <svg viewBox="0 0 120 120" className="w-spin absolute inset-0"><defs><path id="c" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" /></defs><circle cx="60" cy="60" r="58" fill={BUTTER} /><text fontSize="11.5" fontWeight="700" fill={CHOC} letterSpacing="2"><textPath href="#c">FRESH BAKES • EVERY MORNING • </textPath></text></svg>
              <span className="relative text-[30px]">🥐</span>
            </div>
            <div className="w-up space-y-2 text-[13px] text-[#fdf3e2]" style={{ animationDelay: ".9s" }}>
              <p>{site.city.toLowerCase()} · {hm}</p>
              <Sticker r={0} bg={open ? "#b7e4a8" : "#f6b8a0"}>● {open ? "open now · till 22:00" : "closed · opens 7:00"}</Sticker>
              <a href="#menu" className="block"><Sticker r={0} bg={CHOC} color={BUTTER}>see the menu →</Sticker></a>
            </div>
          </div>
        </div>
      </section>

      {/* Wordmark */}
      <section className="px-4 pb-10 pt-16" style={{ background: CHOC }}><Wordmark /></section>

      {/* Bento */}
      <section id="our" className="grid gap-4 p-4 md:grid-cols-2 md:p-6">
        <div className="grid gap-4">
          <Reveal className="rounded-[26px] p-8 text-[#fbe7a1] md:p-10" style={{ background: CHOC }}>
            <Sticker r={-3}>hello, neighbour</Sticker>
            <p className="mt-6 text-[clamp(26px,2.6vw,38px)] leading-[1.18]" style={{ fontFamily: FUN, fontWeight: 400 }}>coffee when you need it, a bake when you&apos;re peckish, and a sunny seat for as long as the day takes.</p>
          </Reveal>
          <Reveal delay={120} className="rounded-[26px] p-8 md:p-10" style={{ background: BUTTER }}>
            <p className="text-[20px] font-semibold leading-snug">beans from three family farms in chikmagalur, roasted in small batches every week. no fuss, no snobbery, just really good coffee.</p>
            <a href="#beans" className="mt-6 inline-flex items-center gap-1 font-semibold underline decoration-2 underline-offset-4">meet our farmers <ArrowRight className="size-4" /></a>
          </Reveal>
          <div className="grid grid-cols-3 gap-4">
            {site.about.stats.map(([n, l], i) => <Reveal key={l} delay={i * 100} className="rounded-[22px] bg-[#fbf4e8] p-5 text-center"><p className="text-[30px] leading-none" style={{ fontFamily: FUN }}>{n.toLowerCase()}</p><p className="mt-2 text-[13px] font-medium opacity-70">{l}</p></Reveal>)}
          </div>
        </div>
        <div className="grid gap-4">
          <Reveal scale={0.95} className="relative h-[360px] overflow-hidden rounded-[26px]"><img src={P(site, 2, 1200)} alt="" className="size-full object-cover" /><Sticker r={-6} className="absolute bottom-5 left-5">iced latte o&apos;clock</Sticker></Reveal>
          <Reveal scale={0.95} delay={150} className="relative h-[360px] overflow-hidden rounded-[26px]"><img src={P(site, 1, 1200)} alt="" className="size-full object-cover" /><Sticker r={5} bg={CHOC} color={BUTTER} className="absolute right-5 top-5">baked at 6 am</Sticker></Reveal>
        </div>
      </section>

      <div className="py-4" style={{ background: BUTTER }}>
        <Marquee seconds={30}>{["pour-overs", "cold brew", "croissants", "free wi-fi", "dogs welcome", "board games", "oat milk, no extra charge"].map((w) => <span key={w} className="mx-6 text-[26px]" style={{ fontFamily: FUN }}>{w} ✿</span>)}</Marquee>
      </div>

      {/* Menu */}
      <section id="menu" className="px-4 py-24 md:px-8" style={{ background: CREAM }}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className="text-[clamp(48px,7vw,110px)] leading-[.9]" style={{ fontFamily: FUN }}>today&apos;s<br />menu</h2>
          <div className="flex gap-2 rounded-full p-1.5" style={{ background: "#efe2cc" }}>
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => <button key={k} onClick={() => setTab(k)} className="rounded-full px-5 py-2 text-[15px] font-semibold transition" style={{ background: tab === k ? CHOC : "transparent", color: tab === k ? BUTTER : CHOC }}>{k}</button>)}
          </div>
        </div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {tabs[tab].map((m, i) => (
            <div key={tab + m.n} className="w-pop group" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="relative h-[300px] overflow-hidden rounded-[24px]">
                <img src={P(site, m.i, 700)} alt="" className="size-full object-cover transition duration-700 group-hover:scale-105" />
                <Sticker r={i % 2 ? 6 : -6} className="absolute right-3 top-3 text-[15px]">{m.p}</Sticker>
              </div>
              <p className="mt-3 text-[19px] font-semibold">{m.n}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Beans */}
      <section id="beans" className="grid items-center gap-10 px-4 py-24 text-[#fbe7a1] md:grid-cols-2 md:px-8" style={{ background: CHOC }}>
        <Reveal><Sticker r={-3}>the roastery</Sticker><h2 className="mt-6 text-[clamp(40px,5vw,80px)] leading-[.95]" style={{ fontFamily: FUN }}>roasted upstairs, every thursday.</h2><p className="mt-6 max-w-[460px] text-[17px] leading-relaxed text-[#f6e9d4]/80">{site.about.text}</p></Reveal>
        <div className="relative h-[520px]">
          <Reveal className="absolute left-0 top-0 h-[380px] w-[62%] overflow-hidden rounded-[26px]"><img src={P(site, 12, 1000)} alt="" className="size-full object-cover" /></Reveal>
          <Reveal delay={200} className="w-bob absolute bottom-0 right-0 h-[300px] w-[52%] overflow-hidden rounded-[26px] border-[6px]" style={{ borderColor: CHOC, ["--r" as string]: "3deg" }}><img src={P(site, 13, 800)} alt="" className="size-full object-cover" /></Reveal>
        </div>
      </section>

      {/* Reels */}
      <section className="px-4 py-24 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 text-[#fdf3e2]"><h2 className="text-[clamp(44px,6vw,96px)] leading-[.9]" style={{ fontFamily: FUN, color: BUTTER }}>watch us pour</h2><p className="max-w-[340px] text-[16px]">little films from behind the counter. follow along on instagram @kokicoffeeandco.</p></div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">{site.reels.map((r, i) => <Reveal key={i} delay={i * 100}><ReelAd site={site} reel={r} /></Reveal>)}</div>
      </section>

      {/* Visit */}
      <section id="visit" className="grid gap-4 p-4 md:grid-cols-[1.2fr_1fr] md:p-6" style={{ background: MOCHA }}>
        <Reveal className="rounded-[26px] p-8 md:p-12" style={{ background: BUTTER }}>
          <h2 className="text-[clamp(44px,5.6vw,88px)] leading-[.92]" style={{ fontFamily: FUN }}>come say hi</h2>
          <div className="mt-10 grid gap-6 text-[17px] sm:grid-cols-2">
            <div><p className="text-[13px] font-semibold opacity-60">find us</p><p className="mt-1 font-medium">{site.contact.address.toLowerCase()}</p></div>
            <div><p className="text-[13px] font-semibold opacity-60">opening hours</p><p className="mt-1 font-medium">{site.contact.hours.toLowerCase()}</p></div>
            <div><p className="text-[13px] font-semibold opacity-60">call or whatsapp</p><p className="mt-1 font-medium">{site.contact.phone}</p></div>
            <div><p className="text-[13px] font-semibold opacity-60">what people say</p><p className="mt-1 font-medium">“{site.quote.text.toLowerCase()}”</p></div>
          </div>
          <a href="#" className="mt-10 inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-[16px] font-semibold" style={{ background: CHOC, color: BUTTER }}>book a table <ArrowRight className="size-4" /></a>
        </Reveal>
        <Reveal delay={150} className="relative min-h-[420px] overflow-hidden rounded-[26px]"><img src={P(site, 17, 1100)} alt="" className="absolute inset-0 size-full object-cover" /></Reveal>
      </section>

      <footer className="px-4 pb-24 pt-10 md:px-8" style={{ background: CHOC }}>
        <p className="text-center text-[clamp(36px,8.5vw,150px)] leading-none" style={{ fontFamily: FUN, color: BUTTER }}>Koki Coffee &amp; Co.</p>
        <p className="mt-4 text-center text-[13px] text-[#f6e9d4]/60">sample website made with vibly · photos & video: pexels</p>
      </footer>
      <SampleBadge site={site} dark={false} />
    </div>
  );
}
