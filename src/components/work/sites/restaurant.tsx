"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { WorkSite } from "@/content/work";
import { ReelAd } from "../media";
import { Marquee, P, Reveal, SampleBadge, useScrollY, Words } from "../kit";

const H = "var(--w-aboreto)";
const B = "var(--font-inter)";
const SAGE = "#7e9684";
const CREAM = "#f2ede4";
const INK = "#1d1f1b";

/** The restaurant's mark: a sprig of curry leaves. */
function Sprig({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  const leaves = [[-1, 18], [1, 30], [-1, 42], [1, 54], [-1, 66]] as const;
  return (
    <svg viewBox="0 0 60 100" className={className} style={style} fill="currentColor">
      <path d="M30 96 C30 70 30 40 30 6" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {leaves.map(([s, y], i) => <ellipse key={i} cx={30 + s * 11} cy={y} rx="11" ry="5" transform={`rotate(${s * -32} ${30 + s * 11} ${y})`} />)}
      <ellipse cx="30" cy="8" rx="5" ry="9" />
    </svg>
  );
}

export function RestaurantSite({ site }: { site: WorkSite }) {
  const y = useScrollY();
  const menu = [
    { n: "Saffron prawns", d: "Tiger prawns in kokum butter, curry-leaf crumb and a squeeze of lime.", p: "Enquire", img: 4 },
    { n: "Galouti on brioche", d: "Smoked lamb kebab that melts on toasted brioche, mint and onion pickle.", p: "Enquire", img: 2 },
    { n: "Lamb shank nihari", d: "Twelve-hour braise with bone marrow, ginger and warm sheermal.", p: "Enquire", img: 9 },
    { n: "Charred paneer tikka", d: "Hung-curd marinade, smoked over charcoal, beetroot and pickled shallot.", p: "Enquire", img: 8 },
    { n: "Coastal fish curry", d: "Seer fish in a tamarind and coconut gravy, red rice and fried curry leaves.", p: "Enquire", img: 6 },
    { n: "Garden thali", d: "Seasonal greens, two dals, pickles and hand-rolled phulkas.", p: "Enquire", img: 15 },
    { n: "Rose & pistachio kulfi", d: "Slow-reduced milk, Kashmiri saffron, rose petals and crushed pistachio.", p: "Enquire", img: 3 },
  ];
  const [dish, setDish] = useState(0);

  return (
    <div className="min-h-screen" style={{ fontFamily: B, background: CREAM, color: INK }}>
      {/* Intro: the sprig grows, then the curtain lifts */}
      <div className="pointer-events-none fixed inset-0 z-[90] grid place-items-center" style={{ background: SAGE, animation: "w-fade-out 2.3s ease both" }}>
        <Sprig className="h-20 text-[#eef0e6]" style={{ animation: "w-leaf 1.4s cubic-bezier(.2,.75,.2,1) both" }} />
      </div>

      {/* Hero */}
      <section className="relative h-screen min-h-[700px] overflow-hidden text-[#f4efe6]">
        <img src={P(site, 0, 2400)} alt="" className="hero-zoom absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,.25)_45%,rgba(0,0,0,.55))]" />
        <div className="relative flex items-center justify-between px-6 py-5 text-[13px] md:px-10">
          <span className="opacity-90">Welcome to Saffron Table <span className="opacity-60">/ Modern Indian / Since 2019</span></span>
          <nav className="hidden gap-2 opacity-90 md:flex">{["About", "Menu", "Chef", "Reserve", "Contact"].map((l, i) => <span key={l}>{i > 0 && <span className="mr-2 opacity-50">/</span>}<a href={`#${l.toLowerCase()}`} className="hover:opacity-70">{l}</a></span>)}</nav>
        </div>
        <div className="relative px-6 pt-[9vh] md:px-10">
          <h1 className="max-w-[820px] text-[clamp(30px,3.9vw,58px)] leading-[1.12]" style={{ fontFamily: H }}>
            <Words text="A modern table for old family recipes, cooked slowly and served generously." delay={2100} stagger={60} />
          </h1>
          <a href="#reserve" className="w-up mt-8 inline-flex items-center gap-2 rounded-full bg-[#2b2d28]/80 px-6 py-3 text-[14px] backdrop-blur transition hover:bg-[#f4efe6] hover:text-black" style={{ animationDelay: "2.8s" }}>Make a reservation</a>
        </div>
        <p className="w-up absolute bottom-[40vh] right-6 max-w-[320px] text-[13.5px] leading-relaxed opacity-90 md:right-10" style={{ animationDelay: "3s" }}>{site.intro}</p>
        <p className="absolute -bottom-[0.18em] left-0 whitespace-nowrap text-[clamp(110px,22vw,380px)] leading-none" style={{ fontFamily: H, transform: `translateX(${-y * 0.35}px)` }}>SAFFRON TABLE</p>
      </section>

      {/* About on sage */}
      <section id="about" className="relative overflow-hidden px-6 py-32 text-[#f4efe6] md:px-10" style={{ background: SAGE }}>
        <Sprig className="pointer-events-none absolute -right-20 top-10 h-[720px] text-white/[.07]" style={{ transform: `rotate(${18 + y * 0.02}deg)` }} />
        <Reveal className="relative mx-auto max-w-[980px] text-center">
          <p className="text-[12px] tracking-[0.3em] opacity-75">OUR STORY</p>
          <h2 className="mt-6 text-[clamp(28px,3.4vw,50px)] leading-[1.2]" style={{ fontFamily: H }}>Recipes from three generations, plated for today.</h2>
          <p className="mx-auto mt-6 max-w-[620px] text-[16px] leading-relaxed opacity-85">{site.about.text}</p>
        </Reveal>
        <div className="relative mx-auto mt-20 grid max-w-[1100px] items-start gap-6 md:grid-cols-[1fr_1.25fr_1fr]">
          <Reveal y={70} className="h-[360px] overflow-hidden rounded-[4px] md:mt-28"><img src={P(site, 13, 900)} alt="" className="size-full object-cover" /></Reveal>
          <Reveal delay={120} className="h-[520px] overflow-hidden rounded-[4px]"><img src={P(site, 10, 1100)} alt="" className="size-full object-cover" /></Reveal>
          <Reveal y={70} delay={240} className="h-[360px] overflow-hidden rounded-[4px] md:mt-12"><img src={P(site, 12, 900)} alt="" className="size-full object-cover" /></Reveal>
        </div>
        <div className="relative mx-auto mt-20 grid max-w-[900px] grid-cols-3 border-t border-white/25 pt-8 text-center">
          {site.about.stats.map(([n, l]) => <div key={l}><p className="text-[clamp(26px,3vw,44px)]" style={{ fontFamily: H }}>{n}</p><p className="mt-1 text-[12px] tracking-[0.2em] opacity-75">{l.toUpperCase()}</p></div>)}
        </div>
      </section>

      {/* Menu */}
      <section id="menu" className="grid gap-10 px-6 py-28 md:grid-cols-[1fr_1.15fr] md:px-10">
        <div className="relative h-[520px] overflow-hidden rounded-[6px] md:sticky md:top-8 md:h-[calc(100vh-4rem)]">
          {menu.map((m, i) => (
            <div key={m.n} className="absolute inset-0 transition-opacity duration-700" style={{ opacity: dish === i ? 1 : 0 }}>
              <img src={P(site, m.img, 600)} alt="" className="absolute inset-0 size-full scale-110 object-cover blur-2xl" />
              <div className="absolute inset-0 bg-black/10" />
              <img src={P(site, m.img, 900)} alt={m.n} className="absolute left-1/2 top-1/2 h-[52%] w-[60%] object-cover shadow-2xl transition-transform duration-[1200ms]" style={{ transform: `translate(-50%,-50%) scale(${dish === i ? 1 : 0.92})` }} />
            </div>
          ))}
          <p className="absolute bottom-5 left-5 text-[12px] tracking-[0.25em] text-white/85">CHEF&apos;S MENU · {String(dish + 1).padStart(2, "0")}/{String(menu.length).padStart(2, "0")}</p>
        </div>
        <div>
          <p className="text-[12px] tracking-[0.3em] text-black/50">THE MENU</p>
          <h2 className="mt-4 text-[clamp(30px,3.4vw,50px)] leading-[1.1]" style={{ fontFamily: H }}>Dinner, from 7 pm</h2>
          <ul className="mt-10">
            {menu.map((m, i) => (
              <li key={m.n} onMouseEnter={() => setDish(i)} onClick={() => setDish(i)} className="cursor-pointer border-t border-black/15 py-7 transition-opacity duration-300" style={{ opacity: dish === i ? 1 : 0.55 }}>
                <Reveal y={20}>
                  <div className="flex items-baseline justify-between gap-6"><h3 className="text-[clamp(20px,2.2vw,32px)]" style={{ fontFamily: H }}>{m.n.toUpperCase()}</h3><span className="text-[clamp(20px,2vw,28px)]" style={{ fontFamily: H }}>{m.p}</span></div>
                  <p className="mt-2 max-w-[480px] text-[14px] leading-relaxed text-black/60">{m.d}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Chef */}
      <section id="chef" className="grid items-center gap-12 px-6 py-28 text-[#f4efe6] md:grid-cols-2 md:px-10" style={{ background: INK }}>
        <Reveal scale={0.95} className="h-[600px] overflow-hidden rounded-[4px]"><img src={P(site, 11, 1300)} alt="" className="size-full object-cover" /></Reveal>
        <Reveal delay={150}>
          <p className="text-[12px] tracking-[0.3em] opacity-60">THE CHEF</p>
          <h2 className="mt-6 text-[clamp(28px,3.2vw,48px)] leading-[1.2]" style={{ fontFamily: H }}>“My grandmother never measured. I spent ten years learning to.”</h2>
          <p className="mt-6 max-w-[460px] text-[15px] leading-relaxed opacity-70">Chef Rukhsana Begum trained in Lucknow and Lyon. Her kitchen grinds spices every morning, makes paneer in-house and changes the tasting menu with the season.</p>
          <p className="mt-8 text-[13px] tracking-[0.25em] opacity-60">RUKHSANA BEGUM · HEAD CHEF</p>
        </Reveal>
      </section>

      {/* Gallery */}
      <section className="py-6" style={{ background: INK }}>
        <Marquee seconds={70}>{[1, 14, 5, 18, 7, 16, 19, 17].map((p, i) => <img key={i} src={P(site, p, 700)} alt="" className={`mr-4 rounded-[4px] object-cover ${i % 2 ? "h-[300px] w-[240px]" : "h-[300px] w-[420px]"}`} />)}</Marquee>
      </section>

      {/* Reels */}
      <section className="px-6 py-28 text-[#f4efe6] md:px-10" style={{ background: SAGE }}>
        <div className="flex flex-wrap items-end justify-between gap-6"><h2 className="text-[clamp(30px,3.4vw,50px)]" style={{ fontFamily: H }}>From our kitchen</h2><p className="max-w-[360px] text-[14px] opacity-80">Behind the pass, the brunch counters and the Friday chef&apos;s table.</p></div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">{site.reels.map((r, i) => <Reveal key={i} delay={i * 100}><ReelAd site={site} reel={r} /></Reveal>)}</div>
      </section>

      {/* Reserve */}
      <section id="reserve" className="mx-auto grid max-w-[1150px] gap-12 px-6 py-28 md:grid-cols-2">
        <Reveal>
          <p className="text-[12px] tracking-[0.3em] text-black/50">RESERVATIONS</p>
          <h2 className="mt-4 text-[clamp(30px,3.4vw,50px)] leading-[1.1]" style={{ fontFamily: H }}>Book your table</h2>
          <p className="mt-6 max-w-[420px] text-[15px] leading-relaxed text-black/60">“{site.quote.text}”<br /><span className="mt-2 block text-[13px] text-black/45">{site.quote.who}</span></p>
          <dl className="mt-10 space-y-4 text-[14px]">
            <div><dt className="text-[12px] tracking-[0.2em] text-black/45">ADDRESS</dt><dd className="mt-1">{site.contact.address}</dd></div>
            <div><dt className="text-[12px] tracking-[0.2em] text-black/45">HOURS</dt><dd className="mt-1">{site.contact.hours}</dd></div>
          </dl>
        </Reveal>
        <Reveal delay={150} className="space-y-3 self-center">
          <div className="grid grid-cols-3 gap-3">{[["Date", "Fri, 12 Dec"], ["Time", "8:00 pm"], ["Guests", "2 people"]].map(([l, v]) => <div key={l} className="border-b border-black/25 py-3"><p className="text-[11px] tracking-[0.2em] text-black/45">{l.toUpperCase()}</p><p className="mt-1 text-[15px]">{v}</p></div>)}</div>
          <div className="border-b border-black/25 py-3"><p className="text-[11px] tracking-[0.2em] text-black/45">NAME</p><p className="mt-1 text-[15px] text-black/35">Your full name</p></div>
          <div className="border-b border-black/25 py-3"><p className="text-[11px] tracking-[0.2em] text-black/45">PHONE</p><p className="mt-1 text-[15px] text-black/35">+91</p></div>
          <a href="#" className="mt-4 flex items-center justify-center gap-2 rounded-full py-4 text-[14px] text-[#f4efe6]" style={{ background: INK }}>Confirm reservation<ArrowUpRight className="size-4" /></a>
        </Reveal>
      </section>

      <footer id="contact" className="overflow-hidden px-6 pb-24 pt-16 text-[#f4efe6] md:px-10" style={{ background: INK }}>
        <div className="flex flex-wrap justify-between gap-6 text-[13px] opacity-70"><span>{site.contact.phone}</span><span>Instagram / Zomato / Google</span><span>Sample website made with Vibly · Photos & video: Pexels</span></div>
        <p className="mt-12 whitespace-nowrap text-[clamp(60px,13vw,220px)] leading-[.9]" style={{ fontFamily: H }}>SAFFRON</p>
      </footer>
      <SampleBadge site={site} dark={false} />
    </div>
  );
}
