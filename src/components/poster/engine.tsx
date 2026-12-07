"use client";
import { forwardRef, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Poster composition engine. AI generates only the artwork/background; all promotional text,
 * prices, logo and the real product photo are laid out here with exact typography, so offers
 * are always spelled correctly and the product is never altered.
 */
export type PosterData = {
  headline: string; subheadline: string; offer: string; cta: string; badge: string;
  businessName: string; contact: string; logoUrl: string | null; productUrl: string | null; backgroundUrl: string | null;
  colors: { primary: string; secondary: string; accent: string }; headingFont: string; bodyFont: string;
};
export type FormatId = "1:1" | "4:5" | "9:16" | "16:9";
export const FORMATS: Record<FormatId, { w: number; h: number; label: string }> = {
  "1:1": { w: 1080, h: 1080, label: "Instagram post 1:1" },
  "4:5": { w: 1080, h: 1350, label: "Instagram portrait 4:5" },
  "9:16": { w: 1080, h: 1920, label: "Story / Reel / WhatsApp 9:16" },
  "16:9": { w: 1920, h: 1080, label: "Facebook / YouTube 16:9" },
};
export const FONT_OPTIONS = ["Playfair Display", "Cormorant Garamond", "Poppins", "Montserrat", "Bebas Neue", "Inter", "Plus Jakarta Sans"];
const FONT_VAR: Record<string, string> = {
  "Playfair Display": "var(--font-playfair)", "Cormorant Garamond": "var(--font-cormorant)", Poppins: "var(--font-poppins)", Montserrat: "var(--font-montserrat)",
  "Bebas Neue": "var(--font-bebas)", Inter: "var(--font-inter)", "Plus Jakarta Sans": "var(--font-jakarta)",
};
export const fontCss = (name: string) => `${FONT_VAR[name] || "var(--font-inter)"}, ${name}, sans-serif`;

type Render = (d: PosterData, w: number, h: number) => ReactNode;
export type Template = { id: string; name: string; industries: string[]; description: string; render: Render };

/** Scales headline size down as text gets longer. */
const fit = (text: string, base: number, min: number, perChar = 0.9) => Math.max(min, base - Math.max(0, text.length - 12) * perChar);

const abs = (s: CSSProperties): CSSProperties => ({ position: "absolute", ...s });
const cover = (url: string | null, extra?: CSSProperties): CSSProperties => ({ ...(url ? { backgroundImage: `url("${url}")` } : {}), backgroundSize: "cover", backgroundPosition: "center", ...extra });
function Img({ src, style }: { src: string | null; style: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" style={{ objectFit: "cover", display: "block", ...style }} /> : null;
}
function Logo({ d, size, style }: { d: PosterData; size: number; style?: CSSProperties }) {
  if (!d.logoUrl) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={d.logoUrl} alt="" style={{ height: size, width: "auto", maxWidth: size * 3, objectFit: "contain", ...style }} />;
}

/* ------------------------------------------------------------------ */
const luxe: Render = (d, w, h) => {
  const u = w / 1080;
  const landscape = w > h;
  const gold = d.colors.accent || "#E9C46A";
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: "#0b0704", color: "#fff", fontFamily: fontCss(d.bodyFont) }}>
      <div style={abs({ inset: 0, ...cover(d.backgroundUrl) })} />
      <div style={abs({ inset: 0, background: "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0.05), rgba(0,0,0,0.75) 75%)" })} />
      <div style={abs({ inset: 28 * u, border: `${2 * u}px solid ${gold}`, opacity: 0.7, borderRadius: 6 * u })} />
      <div style={abs({ inset: 40 * u, border: `${1 * u}px solid ${gold}`, opacity: 0.35, borderRadius: 4 * u })} />
      <div style={abs({ top: 80 * u, left: 0, right: landscape ? "45%" : 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 * u })}>
        <Logo d={d} size={70 * u} />
        <div style={{ letterSpacing: 10 * u, fontSize: 26 * u, textTransform: "uppercase", color: gold, fontWeight: 600 }}>{d.businessName}</div>
        {d.badge && <div style={{ fontSize: 22 * u, letterSpacing: 4 * u, textTransform: "uppercase", opacity: 0.85 }}>— {d.badge} —</div>}
      </div>
      {d.productUrl && (
        <div style={abs(landscape
          ? { right: 120 * u, top: (h - 760 * u) / 2, width: 620 * u, height: 760 * u, borderRadius: `${310 * u}px ${310 * u}px ${20 * u}px ${20 * u}px`, overflow: "hidden", border: `${4 * u}px solid ${gold}`, boxShadow: `0 0 ${80 * u}px ${gold}55` }
          : { left: "50%", top: h * 0.2, transform: "translateX(-50%)", width: 560 * u, height: Math.min(680 * u, h * 0.42), borderRadius: `${280 * u}px ${280 * u}px ${20 * u}px ${20 * u}px`, overflow: "hidden", border: `${4 * u}px solid ${gold}`, boxShadow: `0 0 ${90 * u}px ${gold}55` })}>
          <Img src={d.productUrl} style={{ width: "100%", height: "100%" }} />
        </div>
      )}
      <div style={abs({ left: landscape ? 100 * u : 70 * u, right: landscape ? "48%" : 70 * u, bottom: landscape ? 160 * u : 110 * u, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 18 * u })}>
        <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 96, 54, 1.4) * u, lineHeight: 1.05, fontWeight: 700, background: `linear-gradient(180deg, #fff6d8, ${gold} 60%, #a7782f)`, WebkitBackgroundClip: "text", color: "transparent" }}>{d.headline}</div>
        {d.subheadline && <div style={{ fontSize: 30 * u, opacity: 0.9, maxWidth: 820 * u }}>{d.subheadline}</div>}
        {d.offer && <div style={{ marginTop: 6 * u, padding: `${14 * u}px ${36 * u}px`, border: `${2 * u}px solid ${gold}`, color: gold, fontSize: 34 * u, fontWeight: 700, letterSpacing: 1 * u, background: "rgba(0,0,0,0.45)" }}>{d.offer}</div>}
        <div style={{ display: "flex", gap: 20 * u, alignItems: "center", fontSize: 24 * u, opacity: 0.9, marginTop: 4 * u }}>
          {d.cta && <span style={{ background: gold, color: "#1a1206", padding: `${10 * u}px ${26 * u}px`, borderRadius: 999, fontWeight: 700 }}>{d.cta}</span>}
          {d.contact && <span>{d.contact}</span>}
        </div>
      </div>
    </div>
  );
};

const splash: Render = (d, w, h) => {
  const u = w / 1080;
  const { primary, accent, secondary } = d.colors;
  const landscape = w > h;
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: secondary, color: "#fff", fontFamily: fontCss(d.bodyFont) }}>
      <div style={abs({ inset: 0, ...cover(d.backgroundUrl), opacity: 0.55 })} />
      <div style={abs({ left: -200 * u, top: landscape ? -100 * u : h * 0.5, width: w * 1.6, height: 520 * u, background: primary, transform: "rotate(-8deg)", opacity: 0.95 })} />
      {d.productUrl && (
        <div style={abs(landscape ? { right: 100 * u, top: (h - 760 * u) / 2, width: 760 * u, height: 760 * u, borderRadius: "50%", overflow: "hidden", border: `${14 * u}px solid #fff`, boxShadow: `0 ${30 * u}px ${80 * u}px rgba(0,0,0,0.45)` } : { left: "50%", top: h * 0.12, transform: "translateX(-50%)", width: 640 * u, height: 640 * u, borderRadius: "50%", overflow: "hidden", border: `${14 * u}px solid #fff`, boxShadow: `0 ${30 * u}px ${80 * u}px rgba(0,0,0,0.45)` })}>
          <Img src={d.productUrl} style={{ width: "100%", height: "100%" }} />
        </div>
      )}
      {d.offer && (
        <div style={abs({ right: landscape ? 760 * u : 60 * u, top: landscape ? 80 * u : h * 0.1, width: 250 * u, height: 250 * u, display: "grid", placeItems: "center", textAlign: "center", background: accent, color: "#1d1d1d", clipPath: "polygon(50% 0%,61% 12%,77% 6%,80% 22%,96% 25%,90% 40%,100% 50%,90% 60%,96% 75%,80% 78%,77% 94%,61% 88%,50% 100%,39% 88%,23% 94%,20% 78%,4% 75%,10% 60%,0% 50%,10% 40%,4% 25%,20% 22%,23% 6%,39% 12%)", fontWeight: 800, fontSize: fit(d.offer, 40, 22, 0.9) * u, padding: 40 * u, lineHeight: 1.05 })}>{d.offer}</div>
      )}
      <div style={abs({ left: 70 * u, right: landscape ? "50%" : 70 * u, bottom: landscape ? 140 * u : 90 * u, display: "flex", flexDirection: "column", gap: 16 * u })}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 * u, fontSize: 26 * u, fontWeight: 600 }}><Logo d={d} size={60 * u} />{d.businessName}</div>
        <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 104, 56, 1.6) * u, lineHeight: 0.98, fontWeight: 800, textShadow: `0 ${6 * u}px ${24 * u}px rgba(0,0,0,0.35)` }}>{d.headline}</div>
        {d.subheadline && <div style={{ fontSize: 32 * u, opacity: 0.95 }}>{d.subheadline}</div>}
        <div style={{ display: "flex", gap: 20 * u, alignItems: "center", marginTop: 8 * u }}>
          {d.cta && <span style={{ background: "#fff", color: primary, padding: `${14 * u}px ${34 * u}px`, borderRadius: 999, fontWeight: 800, fontSize: 28 * u }}>{d.cta}</span>}
          {d.contact && <span style={{ fontSize: 24 * u, opacity: 0.95 }}>{d.contact}</span>}
        </div>
      </div>
    </div>
  );
};

const bold: Render = (d, w, h) => {
  const u = w / 1080;
  const { primary, accent } = d.colors;
  const landscape = w > h;
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: "#0d0d0d", color: "#fff", fontFamily: fontCss(d.bodyFont) }}>
      <div style={abs({ inset: 0, ...cover(d.backgroundUrl), opacity: 0.4 })} />
      <div style={abs({ inset: 0, background: `repeating-linear-gradient(135deg, transparent 0 ${40 * u}px, ${primary}14 ${40 * u}px ${80 * u}px)` })} />
      {d.productUrl && <Img src={d.productUrl} style={abs(landscape ? { right: 0, top: 0, width: "48%", height: "100%", clipPath: "polygon(18% 0,100% 0,100% 100%,0 100%)" } : { right: 0, top: 0, width: "100%", height: "52%", clipPath: "polygon(0 0,100% 0,100% 82%,0 100%)" })} />}
      <div style={abs({ left: 70 * u, right: landscape ? "50%" : 70 * u, bottom: 80 * u, top: landscape ? 80 * u : "auto", display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 18 * u })}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 * u, fontSize: 26 * u, fontWeight: 700, letterSpacing: 3 * u, textTransform: "uppercase" }}><Logo d={d} size={56 * u} />{d.businessName}</div>
        {d.badge && <div style={{ alignSelf: "flex-start", background: accent, color: "#111", padding: `${6 * u}px ${18 * u}px`, fontWeight: 800, fontSize: 24 * u, textTransform: "uppercase" }}>{d.badge}</div>}
        <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 150, 80, 2.4) * u, lineHeight: 0.9, textTransform: "uppercase", fontWeight: 800 }}>{d.headline}</div>
        {d.offer && <div style={{ alignSelf: "flex-start", background: primary, padding: `${16 * u}px ${30 * u}px`, fontSize: fit(d.offer, 64, 34, 1) * u, fontWeight: 900, lineHeight: 1, transform: "skewX(-8deg)" }}>{d.offer}</div>}
        {d.subheadline && <div style={{ fontSize: 30 * u, opacity: 0.9 }}>{d.subheadline}</div>}
        <div style={{ display: "flex", gap: 20 * u, alignItems: "center", fontSize: 24 * u }}>
          {d.cta && <span style={{ border: `${3 * u}px solid #fff`, padding: `${10 * u}px ${26 * u}px`, fontWeight: 800, textTransform: "uppercase" }}>{d.cta}</span>}
          {d.contact && <span style={{ opacity: 0.9 }}>{d.contact}</span>}
        </div>
      </div>
    </div>
  );
};

const minimal: Render = (d, w, h) => {
  const u = w / 1080;
  const { primary, secondary } = d.colors;
  const landscape = w > h;
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: "#f7f3ee", color: "#1d1a17", fontFamily: fontCss(d.bodyFont) }}>
      <div style={abs({ inset: 0, ...cover(d.backgroundUrl), opacity: 0.18 })} />
      <div style={abs(landscape ? { left: 80 * u, top: 80 * u, bottom: 80 * u, width: 760 * u, borderRadius: 40 * u, background: `${primary}22`, overflow: "hidden" } : { left: 80 * u, right: 80 * u, top: 80 * u, height: h * 0.5, borderRadius: 40 * u, background: `${primary}22`, overflow: "hidden" })}>
        {d.productUrl ? <Img src={d.productUrl} style={{ width: "100%", height: "100%" }} /> : <div style={{ width: "100%", height: "100%", ...cover(d.backgroundUrl) }} />}
      </div>
      <div style={abs(landscape ? { left: 920 * u, right: 90 * u, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 * u } : { left: 90 * u, right: 90 * u, top: h * 0.5 + 130 * u, bottom: 70 * u, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18 * u })}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 * u }}>
          {d.badge && <div style={{ fontSize: 22 * u, letterSpacing: 6 * u, textTransform: "uppercase", color: primary, fontWeight: 600 }}>{d.badge}</div>}
          <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 88, 50, 1.3) * u, lineHeight: 1.04, fontWeight: 600, color: secondary }}>{d.headline}</div>
          {d.subheadline && <div style={{ fontSize: 30 * u, color: "#5c554e" }}>{d.subheadline}</div>}
          {d.offer && <div style={{ fontSize: 36 * u, fontWeight: 700, color: primary }}>{d.offer}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: `${2 * u}px solid #1d1a1722`, paddingTop: 22 * u, gap: 20 * u }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 * u }}>
            <Logo d={d} size={56 * u} />
            <div><div style={{ fontWeight: 700, fontSize: 26 * u }}>{d.businessName}</div>{d.contact && <div style={{ fontSize: 20 * u, color: "#6f675f" }}>{d.contact}</div>}</div>
          </div>
          {d.cta && <div style={{ fontSize: 24 * u, fontWeight: 700, borderBottom: `${3 * u}px solid ${primary}`, paddingBottom: 4 * u }}>{d.cta} →</div>}
        </div>
      </div>
    </div>
  );
};

const estate: Render = (d, w, h) => {
  const u = w / 1080;
  const { primary, secondary } = d.colors;
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: secondary, fontFamily: fontCss(d.bodyFont) }}>
      <div style={abs({ inset: 0, ...cover(d.productUrl || d.backgroundUrl) })} />
      <div style={abs({ inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.35) 100%)" })} />
      <div style={abs({ top: 60 * u, left: 60 * u, right: 60 * u, display: "flex", justifyContent: "space-between", alignItems: "center", color: "#fff" })}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 * u, fontSize: 28 * u, fontWeight: 700 }}><Logo d={d} size={60 * u} />{d.businessName}</div>
        {d.badge && <div style={{ background: primary, padding: `${8 * u}px ${20 * u}px`, borderRadius: 999, fontSize: 22 * u, fontWeight: 700 }}>{d.badge}</div>}
      </div>
      <div style={abs({ left: 50 * u, right: 50 * u, bottom: 50 * u, background: "#fff", borderRadius: 28 * u, padding: 44 * u, color: "#10233a", display: "flex", flexDirection: "column", gap: 14 * u, boxShadow: `0 ${20 * u}px ${60 * u}px rgba(0,0,0,0.3)` })}>
        <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 70, 42, 1) * u, fontWeight: 700, lineHeight: 1.05 }}>{d.headline}</div>
        {d.subheadline && <div style={{ fontSize: 28 * u, color: "#4b5d70" }}>{d.subheadline}</div>}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20 * u, marginTop: 8 * u, flexWrap: "wrap" }}>
          {d.offer && <div style={{ background: `${primary}18`, color: primary, padding: `${12 * u}px ${24 * u}px`, borderRadius: 14 * u, fontWeight: 800, fontSize: 30 * u }}>{d.offer}</div>}
          {d.cta && <div style={{ background: primary, color: "#fff", padding: `${14 * u}px ${30 * u}px`, borderRadius: 14 * u, fontWeight: 700, fontSize: 26 * u }}>{d.cta}</div>}
        </div>
        {d.contact && <div style={{ fontSize: 22 * u, color: "#6a7a8a", borderTop: "1px solid #e5e9ee", paddingTop: 14 * u }}>{d.contact}</div>}
      </div>
    </div>
  );
};

const festive: Render = (d, w, h) => {
  const u = w / 1080;
  const { primary, accent } = d.colors;
  const ring = (size: number, op: number) => abs({ left: "50%", top: "50%", width: size * u, height: size * u, marginLeft: (-size / 2) * u, marginTop: (-size / 2) * u, borderRadius: "50%", border: `${3 * u}px dashed ${accent}`, opacity: op });
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: `radial-gradient(circle at 50% 45%, ${primary}, #1b0630 70%)`, color: "#fff", fontFamily: fontCss(d.bodyFont) }}>
      <div style={abs({ inset: 0, ...cover(d.backgroundUrl), opacity: 0.35, mixBlendMode: "screen" })} />
      <div style={ring(900, 0.25)} /><div style={ring(760, 0.35)} /><div style={ring(620, 0.5)} />
      <div style={abs({ left: "50%", top: "50%", width: 480 * u, height: 480 * u, marginLeft: -240 * u, marginTop: -240 * u - (h > w ? 120 * u : 0), borderRadius: "50%", overflow: "hidden", border: `${8 * u}px solid ${accent}`, boxShadow: `0 0 ${120 * u}px ${accent}88`, background: "#00000033" })}>
        {d.productUrl ? <Img src={d.productUrl} style={{ width: "100%", height: "100%" }} /> : <div style={{ display: "grid", placeItems: "center", height: "100%", fontSize: 50 * u, fontWeight: 800, color: accent, textAlign: "center", padding: 30 * u }}>{d.offer}</div>}
      </div>
      <div style={abs({ top: 70 * u, left: 0, right: 0, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 * u })}>
        <Logo d={d} size={64 * u} />
        {d.badge && <div style={{ fontSize: 26 * u, letterSpacing: 8 * u, textTransform: "uppercase", color: accent }}>{d.badge}</div>}
        <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 92, 50, 1.4) * u, fontWeight: 700, lineHeight: 1.05, padding: `0 ${60 * u}px`, textShadow: `0 0 ${30 * u}px ${accent}66` }}>{d.headline}</div>
      </div>
      <div style={abs({ bottom: 70 * u, left: 60 * u, right: 60 * u, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 * u })}>
        {d.subheadline && <div style={{ fontSize: 28 * u, opacity: 0.95 }}>{d.subheadline}</div>}
        {d.offer && d.productUrl && <div style={{ background: accent, color: "#2a0b3d", padding: `${12 * u}px ${30 * u}px`, borderRadius: 999, fontSize: 34 * u, fontWeight: 800 }}>{d.offer}</div>}
        <div style={{ fontSize: 26 * u, fontWeight: 700 }}>{d.businessName}{d.cta ? ` · ${d.cta}` : ""}</div>
        {d.contact && <div style={{ fontSize: 22 * u, opacity: 0.85 }}>{d.contact}</div>}
      </div>
    </div>
  );
};

const split: Render = (d, w, h) => {
  const u = w / 1080;
  const { primary, secondary, accent } = d.colors;
  const landscape = w >= h;
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: secondary, color: "#fff", fontFamily: fontCss(d.bodyFont), display: "flex", flexDirection: landscape ? "row" : "column" }}>
      <div style={{ flex: 1, position: "relative", ...cover(d.productUrl || d.backgroundUrl) }} />
      <div style={{ flex: 1, background: `linear-gradient(160deg, ${secondary}, ${primary})`, padding: 70 * u, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20 * u }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 * u, fontSize: 26 * u, fontWeight: 700 }}><Logo d={d} size={56 * u} />{d.businessName}</div>
        {d.badge && <div style={{ color: accent, fontSize: 24 * u, letterSpacing: 4 * u, textTransform: "uppercase", fontWeight: 700 }}>{d.badge}</div>}
        <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 84, 46, 1.4) * u, fontWeight: 700, lineHeight: 1.02 }}>{d.headline}</div>
        {d.subheadline && <div style={{ fontSize: 28 * u, opacity: 0.9 }}>{d.subheadline}</div>}
        {d.offer && <div style={{ fontSize: 40 * u, fontWeight: 800, color: accent }}>{d.offer}</div>}
        <div style={{ display: "flex", gap: 18 * u, alignItems: "center", flexWrap: "wrap" }}>
          {d.cta && <span style={{ background: accent, color: "#111", padding: `${12 * u}px ${28 * u}px`, borderRadius: 12 * u, fontWeight: 800, fontSize: 26 * u }}>{d.cta}</span>}
          {d.contact && <span style={{ fontSize: 22 * u, opacity: 0.9 }}>{d.contact}</span>}
        </div>
      </div>
    </div>
  );
};

const story: Render = (d, w, h) => {
  const u = w / 1080;
  const { primary, accent } = d.colors;
  return (
    <div style={{ width: w, height: h, position: "relative", overflow: "hidden", background: "#000", color: "#fff", fontFamily: fontCss(d.bodyFont) }}>
      <div style={abs({ inset: 0, ...cover(d.productUrl || d.backgroundUrl) })} />
      <div style={abs({ inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.6), rgba(0,0,0,0) 35%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.8))" })} />
      <div style={abs({ top: 80 * u, left: 70 * u, right: 70 * u, display: "flex", flexDirection: "column", gap: 16 * u })}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 * u, fontSize: 28 * u, fontWeight: 700 }}><Logo d={d} size={60 * u} />{d.businessName}</div>
        <div style={{ fontFamily: fontCss(d.headingFont), fontSize: fit(d.headline, 100, 56, 1.6) * u, fontWeight: 800, lineHeight: 1 }}>{d.headline}</div>
        {d.subheadline && <div style={{ fontSize: 30 * u, opacity: 0.95 }}>{d.subheadline}</div>}
      </div>
      <div style={abs({ bottom: 90 * u, left: 70 * u, right: 70 * u, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 * u })}>
        {d.offer && <div style={{ background: primary, padding: `${16 * u}px ${30 * u}px`, borderRadius: 18 * u, fontSize: 44 * u, fontWeight: 900, transform: "rotate(-3deg)" }}>{d.offer}</div>}
        {d.cta && <div style={{ background: "#fff", color: "#111", padding: `${16 * u}px ${36 * u}px`, borderRadius: 999, fontWeight: 800, fontSize: 30 * u, boxShadow: `0 0 0 ${8 * u}px ${accent}55` }}>{d.cta}</div>}
        {d.contact && <div style={{ fontSize: 24 * u, opacity: 0.9 }}>{d.contact}</div>}
      </div>
    </div>
  );
};

export const TEMPLATES: Template[] = [
  { id: "luxe", name: "Luxe Gold", industries: ["jewellery", "salon", "general"], description: "Dark velvet, gold frame, arch product window", render: luxe },
  { id: "splash", name: "Color Splash", industries: ["restaurant", "general"], description: "Warm diagonal slab, round hero, starburst offer", render: splash },
  { id: "bold", name: "Bold Sale", industries: ["fashion", "gym", "general"], description: "Huge condensed headline, skewed offer block", render: bold },
  { id: "minimal", name: "Soft Minimal", industries: ["salon", "fashion", "general"], description: "Airy off-white, rounded product card", render: minimal },
  { id: "estate", name: "Property Card", industries: ["real_estate"], description: "Full-bleed photo with information card", render: estate },
  { id: "festive", name: "Festive Glow", industries: ["jewellery", "restaurant", "fashion", "general"], description: "Rangoli rings and glowing medallion", render: festive },
  { id: "split", name: "Split Panel", industries: ["real_estate", "fashion", "general"], description: "Half photo, half brand panel", render: split },
  { id: "story", name: "Story Sticker", industries: ["restaurant", "fashion", "gym", "general"], description: "Full-bleed vertical with sticker CTA", render: story },
];
export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** Renders a poster at its true pixel size, visually scaled to fit its container. */
export const PosterCanvas = forwardRef<HTMLDivElement, { template: string; data: PosterData; format: FormatId; maxHeight?: number }>(function PosterCanvas({ template, data, format, maxHeight }, ref) {
  const { w, h } = FORMATS[format];
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const byW = el.clientWidth / w;
      const byH = maxHeight ? maxHeight / h : Infinity;
      setScale(Math.min(byW, byH));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h, maxHeight]);
  return (
    <div ref={wrap} className="w-full">
      <div style={{ width: w * scale, height: h * scale, overflow: "hidden", margin: "0 auto", borderRadius: 12, boxShadow: "0 10px 40px rgba(0,0,0,0.18)" }}>
        <div ref={ref} style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          {templateById(template).render(data, w, h)}
        </div>
      </div>
    </div>
  );
});

export async function exportPoster(node: HTMLElement, format: FormatId, type: "png" | "jpeg" = "png"): Promise<Blob> {
  const { toBlob, toJpeg } = await import("html-to-image");
  const { w, h } = FORMATS[format];
  const opts = { width: w, height: h, pixelRatio: 1, cacheBust: true, style: { transform: "none" } };
  if (type === "jpeg") {
    const dataUrl = await toJpeg(node, { ...opts, quality: 0.95, backgroundColor: "#ffffff" });
    return await (await fetch(dataUrl)).blob();
  }
  const blob = await toBlob(node, opts);
  if (!blob) throw new Error("Export failed");
  return blob;
}

export const SAMPLE_DATA = (over: Partial<PosterData> = {}): PosterData => ({
  headline: "Bridal Gold Collection", subheadline: "Handcrafted heirlooms for your big day", offer: "15% OFF Making Charges", cta: "Visit Today", badge: "Wedding Season",
  businessName: "Royal Jewellers", contact: "Banjara Hills, Hyderabad", logoUrl: null, productUrl: null, backgroundUrl: null,
  colors: { primary: "#B8325A", secondary: "#1F1147", accent: "#E9C46A" }, headingFont: "Playfair Display", bodyFont: "Inter", ...over,
});
