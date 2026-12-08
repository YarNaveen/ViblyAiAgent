"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Volume2, VolumeX } from "lucide-react";
import { PosterCanvas, SAMPLE_DATA } from "@/components/poster/engine";
import { px, pxVideo, type WorkPoster, type WorkReel, type WorkSite } from "@/content/work";

/** Plays a muted looping video only while it is on screen (saves data and CPU). */
function useInViewPlayback() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { v.preload = "auto"; void v.play().catch(() => {}); } else v.pause();
    }, { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return ref;
}

/** A vertical video ad: stock footage plus Vibly's animated text, brand and call to action. */
export function ReelAd({ site, reel, className = "" }: { site: WorkSite; reel: WorkReel; className?: string }) {
  const ref = useInViewPlayback();
  const [muted, setMuted] = useState(true);
  const bar = useRef<HTMLDivElement>(null);
  const accent = site.theme.accent;
  return (
    <div className={`group relative aspect-[9/16] overflow-hidden rounded-[22px] bg-black shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)] ${className}`}>
      <video ref={ref} src={pxVideo(site.videos[reel.video])} poster={px(site.photos[reel.video % site.photos.length], 500)} muted={muted} loop playsInline preload="none"
        onTimeUpdate={(e) => { if (bar.current) bar.current.style.transform = `scaleX(${e.currentTarget.currentTime / (e.currentTarget.duration || 1)})`; }}
        className="absolute inset-0 size-full object-cover" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55)_0%,transparent_28%,transparent_55%,rgba(0,0,0,.8)_100%)]" />
      {/* progress */}
      <div className="absolute inset-x-3 top-3 h-[3px] overflow-hidden rounded-full bg-white/25"><div ref={bar} className="h-full origin-left scale-x-0 rounded-full bg-white transition-transform duration-300 ease-linear" /></div>
      {/* brand */}
      <div className="absolute left-3 right-12 top-6 flex min-w-0 items-center gap-2">
        <span className="grid size-7 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: accent }}>{site.name[0]}</span>
        <span className="truncate text-[12px] font-semibold text-white drop-shadow">{site.name}</span>
      </div>
      <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute" : "Mute"} className="absolute right-3 top-6 grid size-8 place-items-center rounded-full bg-black/35 text-white backdrop-blur">
        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </button>
      {/* copy */}
      <div className="absolute inset-x-4 bottom-4 text-white">
        <p className="reel-hook text-[22px] font-extrabold leading-[1.05] tracking-tight drop-shadow-lg" style={{ fontFamily: "var(--font-jakarta)" }}>{reel.hook}</p>
        <p className="mt-1.5 text-[12.5px] text-white/85">{reel.line}</p>
        <span className="mt-3 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[12px] font-semibold text-white" style={{ background: accent }}>{reel.cta}<ArrowUpRight className="size-3.5" /></span>
      </div>
    </div>
  );
}

/** A poster designed with Vibly's poster engine, using the business's photo. */
export function WorkPosterCard({ site, poster, maxHeight }: { site: WorkSite; poster: WorkPoster; maxHeight?: number }) {
  const photo = px(site.photos[poster.photo % site.photos.length], 1080);
  const data = SAMPLE_DATA({ businessName: site.name, contact: site.contact.address.split(",").slice(-2).join(",").trim(), bodyFont: "Inter", ...poster.data, backgroundUrl: photo, productUrl: photo });
  return <PosterCanvas template={poster.template} format={poster.format} data={data} maxHeight={maxHeight} />;
}
