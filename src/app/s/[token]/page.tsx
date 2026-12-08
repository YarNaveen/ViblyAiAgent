"use client";
import Link from "next/link";
import { use, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Clapperboard, Globe, Loader2, Palette, ShieldCheck } from "lucide-react";
import { PosterCanvas, SAMPLE_DATA, type FormatId } from "@/components/poster/engine";
import { playbookFor } from "@/lib/playbooks";
import { api, useApi } from "@/lib/client";
import { svgUrl } from "@/lib/svg";

type Demo = { id: string; title: string; kind: "video" | "image" | "link"; url: string };
type PublicLead = { lead: { name: string; category: string; industry: string; area: string; pitch: { headline?: string; tagline?: string }; status: string; demo: boolean }; company: string; whatsapp?: string; demos: Demo[] };

const PALETTE: Record<string, { primary: string; secondary: string; accent: string; font: string }> = {
  jewellery: { primary: "#B8325A", secondary: "#1F1147", accent: "#E9C46A", font: "Playfair Display" },
  restaurant: { primary: "#D9480F", secondary: "#2B0F05", accent: "#FFD43B", font: "Poppins" },
  salon: { primary: "#C2255C", secondary: "#2B0F1E", accent: "#F2A7C3", font: "Cormorant Garamond" },
  gym: { primary: "#E10600", secondary: "#0B0B0B", accent: "#FF7A00", font: "Bebas Neue" },
  fashion: { primary: "#7048E8", secondary: "#141021", accent: "#FFC75F", font: "Montserrat" },
  real_estate: { primary: "#1C7ED6", secondary: "#0B1A2B", accent: "#FAB005", font: "Montserrat" },
  general: { primary: "#E11D48", secondary: "#1F2421", accent: "#F5C542", font: "Plus Jakarta Sans" },
};

export default function SamplePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const d = useApi<PublicLead>(`/api/public/lead/${token}`);
  const [busy, setBusy] = useState(false);
  const l = d.data?.lead;

  const posters = useMemo(() => {
    if (!l) return [];
    const pal = PALETTE[l.industry] || PALETTE.general;
    const base = playbookFor(l.industry).defaultTemplate;
    const formats: { f: FormatId; tpl: string }[] = [{ f: "4:5", tpl: base }, { f: "9:16", tpl: base === "minimal" ? "bold" : "minimal" }, { f: "1:1", tpl: base === "splash" ? "bold" : "splash" }];
    return formats.map(({ f, tpl }, i) => ({
      f, tpl,
      data: SAMPLE_DATA({
        headline: l.pitch.headline || l.name, subheadline: l.pitch.tagline || `${l.category} in ${l.area}`, offer: "", badge: "", cta: "Visit us",
        businessName: l.name, contact: l.area, colors: { primary: pal.primary, secondary: pal.secondary, accent: pal.accent }, headingFont: pal.font,
        backgroundUrl: svgUrl(`${l.category} ${l.industry} ${l.name} ${i}`, f),
      }),
    }));
  }, [l]);

  const interested = async () => {
    setBusy(true);
    try {
      const r = await api<{ next: string }>(`/api/public/lead/${token}`, { body: { action: "interested" } });
      router.push(r.next);
    } catch {
      setBusy(false);
    }
  };

  if (d.error) return <Shell><p className="py-32 text-center text-lg">This link is no longer valid.</p></Shell>;
  if (!l) return <Shell><div className="grid h-[70vh] place-items-center"><Loader2 className="size-6 animate-spin" /></div></Shell>;

  return (
    <Shell>
      {l.demo && <p className="mx-auto mb-4 w-fit rounded-[10px] bg-amber-100 px-4 py-1.5 text-[13px] text-amber-900">Demo: this is a sample business, not a real one.</p>}
      <section className="mx-auto max-w-[1100px] px-5 text-center">
        <p className="page-in text-sm font-medium text-[var(--l-body)]">Made for you by {d.data?.company}</p>
        <h1 className="page-in mt-4 text-[40px] font-medium leading-[1.05] tracking-[-0.03em] sm:text-[60px]" style={{ animationDelay: "60ms" }}>Hi {l.name} team,<br />here&apos;s your free poster</h1>
        <p className="page-in mx-auto mt-5 max-w-[600px] text-[17px] leading-relaxed text-[var(--l-body)]" style={{ animationDelay: "120ms" }}>
          A quick sample of what we can make for your business, every week: posters, short videos and a website. Once you join, we use your real logo, photos, products and offers.
        </p>
      </section>

      <section className="mx-auto mt-12 grid max-w-[1100px] items-end gap-4 px-5 sm:grid-cols-3">
        {posters.map((p, i) => (
          <div key={i} className="page-in overflow-hidden rounded-[10px] shadow-[0_30px_60px_-30px_rgba(0,0,0,.35)]" style={{ animationDelay: `${200 + i * 80}ms` }}>
            <PosterCanvas template={p.tpl} format={p.f} data={p.data} />
          </div>
        ))}
      </section>

      {(d.data?.demos.length ?? 0) > 0 && (
        <section className="mx-auto mt-16 max-w-[1100px] px-5">
          <h2 className="text-center text-[30px] font-medium tracking-[-0.03em] sm:text-[40px]">See what we make</h2>
          <p className="mx-auto mt-2 max-w-[520px] text-center text-[16px] text-[var(--l-body)]">Videos, posters, social posts and websites we made for local businesses like yours.</p>
          <div className="mt-8 grid items-start gap-4 sm:grid-cols-3">
            {d.data!.demos.map((m) => (
              <figure key={m.id} className="overflow-hidden rounded-[10px] bg-black shadow-[0_30px_60px_-30px_rgba(0,0,0,.35)]">
                {m.kind === "video" ? <video src={`${m.url}#t=0.3`} controls playsInline preload="metadata" className="aspect-[9/16] w-full object-cover" />
                  : m.kind === "link" ? (
                    <a href={m.url} target="_blank" rel="noopener noreferrer" className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-emerald-50 to-sky-50 p-6 text-center text-ink">
                      <Globe className="size-10" /><span className="break-all text-[14px]">{m.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
                      <span className="text-[13px] font-medium underline">Visit the website</span>
                    </a>
                  ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url} alt={m.title} className="w-full" />
                )}
                <figcaption className="bg-white px-4 py-3 text-[14px] font-medium">{m.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto mt-16 grid max-w-[1100px] gap-3 px-5 sm:grid-cols-3">
        {[{ i: Palette, t: "Posters for every occasion", d: "Festivals, offers and new arrivals, in your language." }, { i: Clapperboard, t: "Short promo videos", d: "Reels and WhatsApp status videos of your products." }, { i: Globe, t: "Your own website", d: "Menu or products, photos, map and a WhatsApp button." }].map((f) => (
          <div key={f.t} className="rounded-[10px] bg-white p-6">
            <f.i className="size-6" />
            <p className="mt-4 text-[18px] font-medium">{f.t}</p>
            <p className="mt-1 text-[15px] text-[var(--l-body)]">{f.d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto mt-12 max-w-[640px] px-5 pb-20 text-center">
        <button onClick={() => void interested()} disabled={busy || l.status === "onboarded"} className="group mx-auto flex h-[60px] w-full max-w-[420px] items-center justify-between rounded-[10px] bg-[var(--l-accent)] pl-7 pr-2 text-[17px] font-medium text-white transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-rose-600/25 disabled:opacity-60">
          {l.status === "onboarded" ? "Thanks, we have your details" : "Yes, I'm interested"}
          <span className="grid size-11 place-items-center rounded-full bg-white/25 transition duration-300 group-hover:rotate-45">{busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUpRight className="size-5" />}</span>
        </button>
        {d.data?.whatsapp && <a href={d.data.whatsapp} target="_blank" rel="noreferrer" className="mx-auto mt-3 flex h-12 w-full max-w-[420px] items-center justify-center rounded-[10px] bg-[#25d366] text-[15px] font-medium text-white">Chat with us on WhatsApp</a>}
        <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[14px] text-[var(--l-body)]">
          <li className="flex items-center gap-1.5"><Check className="size-4" />Free sample first</li>
          <li className="flex items-center gap-1.5"><ShieldCheck className="size-4" />You approve everything first</li>
          <li className="flex items-center gap-1.5"><Check className="size-4" />No card needed</li>
        </ul>
        <p className="mt-10 text-[13px] text-[var(--l-body)]">This sample was made by Mitra, the AI assistant at {d.data?.company}. Not interested? <Link href={`/u/${token}`} className="underline">Stop emails</Link></p>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="landing min-h-screen pb-6">
      <header className="mx-auto flex max-w-[1100px] items-center justify-between px-5 py-6">
        <span className="text-[26px] font-semibold tracking-[-0.04em]">MarketMitra</span>
      </header>
      {children}
    </div>
  );
}
