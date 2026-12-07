/** Demo-mode artwork: deterministic abstract SVG backgrounds derived from the prompt, so the
 *  full poster/video pipeline works without any paid provider. */

const PALETTES: { match: RegExp; colors: string[] }[] = [
  { match: /gold|jewel|bridal|luxury|diamond|necklace|premium|royal/i, colors: ["#120a04", "#3b2410", "#c8963e", "#f6d78b"] },
  { match: /food|restaurant|cafe|biryani|pizza|menu|dish|burger|coffee/i, colors: ["#2a0d02", "#8a2b06", "#f07c1d", "#ffd27a"] },
  { match: /diwali|festival|festive|lamp|celebrat/i, colors: ["#1b0630", "#5b1170", "#ff8a00", "#ffd34d"] },
  { match: /real estate|property|apartment|villa|home|interior/i, colors: ["#0b1a2b", "#1f4e79", "#7fb3d5", "#f2f6fa"] },
  { match: /gym|fitness|workout|sport/i, colors: ["#050505", "#1a1a1a", "#e10600", "#ff7a00"] },
  { match: /salon|beauty|spa|skin|makeup/i, colors: ["#2b0f1e", "#7a2e55", "#f2a7c3", "#ffe7f0"] },
  { match: /fashion|cloth|boutique|saree|dress|wear/i, colors: ["#141021", "#3d2a6e", "#d65db1", "#ffc75f"] },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function demoArtSvg(prompt: string, aspect: string): string {
  const [aw, ah] = aspect.split(":").map(Number);
  const w = 1080;
  const h = Math.round((w * (ah || 1)) / (aw || 1));
  const pal = PALETTES.find((p) => p.match.test(prompt))?.colors ?? ["#0f0c29", "#302b63", "#e11d74", "#f5c542"];
  let seed = hash(prompt + aspect);
  const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0) % 10000) / 10000;
  const blobs = Array.from({ length: 7 }, (_, i) => {
    const r = (0.15 + rnd() * 0.35) * w;
    return `<circle cx="${(rnd() * w).toFixed(0)}" cy="${(rnd() * h).toFixed(0)}" r="${r.toFixed(0)}" fill="${pal[2 + (i % 2)]}" opacity="${(0.12 + rnd() * 0.3).toFixed(2)}" filter="url(#b)"/>`;
  }).join("");
  const sparkles = Array.from({ length: 40 }, () =>
    `<circle cx="${(rnd() * w).toFixed(0)}" cy="${(rnd() * h).toFixed(0)}" r="${(1 + rnd() * 3).toFixed(1)}" fill="${pal[3]}" opacity="${(0.3 + rnd() * 0.6).toFixed(2)}"/>`
  ).join("");
  const rays = Array.from({ length: 5 }, (_, i) => {
    const x = (0.1 + i * 0.2 + rnd() * 0.1) * w;
    return `<polygon points="${x},0 ${x + w * 0.06},0 ${x + w * 0.35},${h} ${x + w * 0.15},${h}" fill="${pal[3]}" opacity="0.05"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${pal[0]}"/><stop offset="0.6" stop-color="${pal[1]}"/><stop offset="1" stop-color="${pal[0]}"/></linearGradient>
<radialGradient id="v" cx="0.5" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>
<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${Math.round(w / 14)}"/></filter>
</defs>
<rect width="100%" height="100%" fill="url(#g)"/>${blobs}${rays}${sparkles}<rect width="100%" height="100%" fill="url(#v)"/>
</svg>`;
}
