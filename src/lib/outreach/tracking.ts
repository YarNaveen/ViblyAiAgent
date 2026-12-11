import { get, now, run } from "../db";

/**
 * Free email open and click tracking, handled by this app (no outside service).
 *
 *  - Opens: each email carries a 1x1 transparent image served by /api/t/o/<message id>.gif.
 *    When the email is opened and its images load, the request marks the message opened.
 *  - Clicks: links in the email go through /api/t/c/<message id>?u=<link>, which records the
 *    click and redirects to the real page. A click also counts as an open (images may be off).
 *
 * The message id is a random 20-character id, so nobody can guess another message's tracker.
 * Limits worth knowing: some mail apps block images (no open is seen until they click), and
 * Apple Mail Privacy Protection loads images for the reader (it can look opened when it isn't).
 * Fetches within a few seconds of sending are ignored: those are mail scanners, not people.
 */

/** Requests this soon after sending are spam scanners and link checkers, not the reader. */
const SCANNER_WINDOW_MS = 10_000;

/** Tracking only works when the email points at an address the reader's mail app can reach. */
export function canTrack(base: string) {
  try {
    const u = new URL(base);
    return u.protocol === "https:" && !/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(u.hostname);
  } catch {
    return false;
  }
}

export const pixelUrl = (base: string, id: string) => `${base}/api/t/o/${id}.gif`;
export const clickUrl = (base: string, id: string, url: string) => `${base}/api/t/c/${id}?u=${encodeURIComponent(url)}`;

/** Links in the email that may be wrapped: web links, except the unsubscribe page (it must always work directly). */
const wrappable = (url: string, base: string) => /^https?:\/\//i.test(url) && !url.startsWith(`${base}/u/`) && !url.includes("/unsubscribe");

/** Adds the open pixel and routes links through the click tracker. */
export function addTracking(html: string, base: string, id: string) {
  const linked = html.replace(/href="([^"]+)"/g, (all, raw: string) => {
    const url = raw.replace(/&amp;/g, "&");
    return wrappable(url, base) ? `href="${clickUrl(base, id, url).replace(/&/g, "&amp;")}"` : all;
  });
  const pixel = `<img src="${pixelUrl(base, id)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0" />`;
  return linked.endsWith("</div>") ? `${linked.slice(0, -6)}${pixel}</div>` : `${linked}${pixel}`;
}

/** Every link the email for this message contains, so the click tracker only ever redirects to them. */
export function linksIn(html: string) {
  return [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}

type Tracked = { id: string; sent_at: string | null; status: string; direction: string; channel: string };

async function sentMessage(id: string) {
  if (!/^lm_[a-z0-9]{10,40}$/i.test(id)) return null;
  const m = await get<Tracked>("SELECT id, sent_at, status, direction, channel FROM lead_messages WHERE id = ?", id);
  return m && m.direction === "out" && m.status === "sent" && m.channel === "email" ? m : null;
}
const tooSoon = (m: Tracked) => Boolean(m.sent_at) && Date.now() - new Date(m.sent_at!).getTime() < SCANNER_WINDOW_MS;

/** Records an open. Returns true when it was counted. */
export async function recordOpen(id: string) {
  const m = await sentMessage(id);
  if (!m || tooSoon(m)) return false;
  const t = now();
  await run("UPDATE lead_messages SET open_count = open_count + 1, opened_at = COALESCE(opened_at, ?), last_opened_at = ? WHERE id = ?", t, t, id);
  return true;
}

/** Records a click (and an open, since images may have been blocked). */
export async function recordClick(id: string) {
  const m = await sentMessage(id);
  if (!m || tooSoon(m)) return false;
  const t = now();
  await run(
    "UPDATE lead_messages SET click_count = click_count + 1, clicked_at = COALESCE(clicked_at, ?), opened_at = COALESCE(opened_at, ?), last_opened_at = ?, open_count = CASE WHEN open_count = 0 THEN 1 ELSE open_count END WHERE id = ?",
    t, t, t, id,
  );
  return true;
}
