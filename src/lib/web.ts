import * as cheerio from "cheerio";
/**
 * Polite, safe reading of a business's own public website.
 * - Only http(s) on standard ports, never internal/private addresses.
 * - Honours robots.txt (rules for our user agent, else "*").
 * - Small timeouts and size caps; HTML only.
 */
export const BOT_UA = "ViblyResearchBot/1.0 (+business research for marketing outreach)";
const BOT_TOKEN = "viblyresearchbot";

export function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (!/^https?:$/.test(u.protocol) || (u.port && !["80", "443"].includes(u.port)) || u.username || u.password) return null;
    const h = u.hostname.toLowerCase();
    if (!h.includes(".") || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".test") && process.env.NODE_ENV === "production") return null;
    if (/^\[|^(10|127|0)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return null;
    return u;
  } catch {
    return null;
  }
}

async function fetchText(url: URL, accept: string, maxBytes: number): Promise<{ ok: boolean; status: number; type: string; text: string; finalUrl: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, redirect: "follow", headers: { "User-Agent": BOT_UA, Accept: accept } });
    const final = safeUrl(res.url || url.toString());
    if (!final) return { ok: false, status: 0, type: "", text: "", finalUrl: url.toString() };
    const text = (await res.text()).slice(0, maxBytes);
    return { ok: res.ok, status: res.status, type: res.headers.get("content-type") || "", text, finalUrl: final.toString() };
  } catch {
    return { ok: false, status: 0, type: "", text: "", finalUrl: url.toString() };
  } finally {
    clearTimeout(t);
  }
}

/* ------------------------------- robots.txt ------------------------------- */

const robotsCache = new Map<string, { rules: { allow: boolean; path: string }[]; at: number }>();

function parseRobots(txt: string) {
  // Group records by user-agent; pick ours if present, else "*".
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (key === "allow" || key === "disallow") && val) cur.rules.push({ allow: key === "allow", path: val });
    }
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== "*" && BOT_TOKEN.includes(a)));
  return (mine || groups.find((g) => g.agents.includes("*")))?.rules || [];
}

function matches(rulePath: string, path: string) {
  const re = new RegExp("^" + rulePath.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*").replace(/\\\$$/, "$"));
  return re.test(path);
}

export async function robotsAllowed(url: URL): Promise<boolean> {
  const key = url.origin;
  let entry = robotsCache.get(key);
  if (!entry || Date.now() - entry.at > 6 * 3600_000) {
    const r = await fetchText(new URL("/robots.txt", url.origin), "text/plain", 200_000);
    // 4xx = no restrictions; network errors/5xx = be cautious and skip.
    const rules = r.ok ? parseRobots(r.text) : r.status >= 400 && r.status < 500 ? [] : [{ allow: false, path: "/" }];
    entry = { rules, at: Date.now() };
    robotsCache.set(key, entry);
  }
  const path = url.pathname + url.search;
  // Longest matching rule wins; Allow wins ties.
  let best: { allow: boolean; path: string } | null = null;
  for (const r of entry.rules) if (matches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  return best ? best.allow : true;
}

/* ------------------------------- Page reading ------------------------------ */

export type Page = { url: string; fetchedAt: string; title: string; description: string; text: string; links: string[]; emails: string[]; phones: string[]; socials: Record<string, string>; images: number };

/** Digits only, Indian numbers normalised to their last 10 digits (for comparing). */
export const phoneKey = (p: string) => { const d = p.replace(/\D/g, ""); return d.length > 10 ? d.slice(-10) : d; };

/** Phone numbers the page itself shows: tel: links (parsed with Cheerio) and Indian mobile/landline patterns in its text. */
export function phonesIn(html: string, text: string): string[] {
  const out = new Map<string, string>();
  const $ = cheerio.load(html);
  $("a[href^='tel:']").each((_, a) => {
    const raw = decodeURIComponent(($(a).attr("href") || "").slice(4)).trim();
    if (phoneKey(raw).length >= 10) out.set(phoneKey(raw), raw);
  });
  for (const m of text.matchAll(/(?:\+?91[\s-]?|0)?(?:[6-9]\d{4}[\s-]?\d{5}|\d{2,4}[\s-]\d{6,8})\b/g)) {
    if (phoneKey(m[0]).length >= 10) out.set(phoneKey(m[0]), m[0].trim());
  }
  return [...out.values()].slice(0, 10);
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BAD_EMAIL = /\.(png|jpe?g|gif|webp|svg)$|example\.|sentry|wixpress|domain\.com|email\.com|@2x|godaddy|yourdomain/i;
const SOCIAL = /https?:\/\/(?:www\.|m\.)?(instagram\.com|facebook\.com|fb\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|linkedin\.com|wa\.me|api\.whatsapp\.com)\/[^"'\s<>)]+/gi;

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

export function htmlToText(html: string) {
  return decode(html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<(br|p|div|li|h[1-6]|tr|section|article)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

/** Fetches one HTML page if robots.txt allows it. Returns null when not allowed or not HTML. */
export async function readPage(raw: string): Promise<Page | null> {
  const url = safeUrl(raw);
  if (!url || !(await robotsAllowed(url))) return null;
  const r = await fetchText(url, "text/html,application/xhtml+xml", 800_000);
  if (!r.ok || !r.type.includes("html")) return null;
  const html = r.text;
  const base = new URL(r.finalUrl);
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim().slice(0, 200);
  const description = decode(html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] || html.match(/<meta[^>]+property=["']og:description["'][^>]*content=["']([^"']*)["']/i)?.[1] || "").trim().slice(0, 400);
  const links: string[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(decode(m[1]), base);
      if (u.hostname === base.hostname && /^https?:$/.test(u.protocol)) links.push(u.origin + u.pathname);
    } catch { /* ignore bad links */ }
  }
  const emails = new Set<string>();
  for (const m of html.matchAll(/mailto:([^"'?>\s]+)/gi)) emails.add(decodeURIComponent(m[1]).toLowerCase());
  for (const m of html.matchAll(EMAIL_RE)) emails.add(m[0].toLowerCase());
  const socials: Record<string, string> = {};
  for (const m of html.matchAll(SOCIAL)) {
    const host = m[1].toLowerCase();
    const k = host.includes("whatsapp") || host === "wa.me" ? "whatsapp" : host.startsWith("youtu") ? "youtube" : host.includes("fb.com") || host.includes("facebook") ? "facebook" : host.includes("twitter") || host === "x.com" ? "x" : host.split(".")[0];
    if (/\/(sharer|share|intent|plugins|dialog)\b/.test(m[0])) continue; // share buttons, not the business's own profile
    socials[k] ??= m[0];
  }
  return {
    url: r.finalUrl, fetchedAt: new Date().toISOString(), title, description, text: htmlToText(html).slice(0, 12000),
    links: [...new Set(links)].slice(0, 200), emails: [...emails].filter((e) => !BAD_EMAIL.test(e) && e.length < 80), socials,
    phones: phonesIn(html, htmlToText(html)),
    images: (html.match(/<img\b/gi) || []).length,
  };
}
