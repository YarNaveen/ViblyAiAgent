import fs from "node:fs";
import path from "node:path";
import { env, MEDIA_DIR } from "./config";
import { recordCost } from "./costs";
import { all, audit, get, insert, now, run, uid } from "./db";

/**
 * Demo videos and images shown to vendors on their personal sample page.
 * Storage: Supabase Storage (free 1 GB) when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set,
 * otherwise the local data folder. Paths are prefixed with where the file lives:
 *   "public:<file>"  – a file in the app's public/ folder (never copied or deleted)
 *   "supabase:<key>" – an object in the Supabase bucket
 *   "<file>"         – a file in DATA_DIR/media
 */
export const MEDIA_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_MEDIA_BYTES = 200 * 1024 * 1024;
export type DemoMedia = { id: string; title: string; industry: string; kind: "video" | "image" | "link"; path: string; mime: string; size: number; created_at: string; resource?: string; link?: string };
/** What a demo resource is. Files: video, poster, post. Links: website. */
export const RESOURCES = [
  { id: "video", label: "Video" }, { id: "poster", label: "Poster" }, { id: "post", label: "Social post" }, { id: "website", label: "Website" },
] as const;
export type Resource = (typeof RESOURCES)[number]["id"];
export const resourceOf = (m: Pick<DemoMedia, "kind" | "resource">): Resource =>
  (RESOURCES.some((r) => r.id === m.resource) ? m.resource : m.kind === "video" ? "video" : m.kind === "link" ? "website" : "poster") as Resource;

/** Identifies the real file type from its first bytes (magic numbers). */
export function sniffMime(b: Buffer): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.toString("ascii", 4, 8) === "ftyp") return "video/mp4";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  return null;
}

const supabaseOn = () => Boolean(env.supabaseUrl && env.supabaseServiceKey);
const SB_PREFIX = "supabase:";

async function supabasePut(key: string, buf: Buffer, mime: string) {
  const url = `${env.supabaseUrl}/storage/v1/object/${env.supabaseBucket}/${key}`;
  const headers = { Authorization: `Bearer ${env.supabaseServiceKey}`, apikey: env.supabaseServiceKey, "Content-Type": mime, "x-upsert": "true" };
  let res = await fetch(url, { method: "POST", headers, body: new Uint8Array(buf) });
  if (res.status === 404 || res.status === 400) {
    // First upload: create the public bucket, then retry.
    await fetch(`${env.supabaseUrl}/storage/v1/bucket`, {
      method: "POST", headers: { Authorization: headers.Authorization, apikey: headers.apikey, "Content-Type": "application/json" },
      body: JSON.stringify({ id: env.supabaseBucket, name: env.supabaseBucket, public: true, file_size_limit: MAX_MEDIA_BYTES }),
    });
    res = await fetch(url, { method: "POST", headers, body: new Uint8Array(buf) });
  }
  if (!res.ok) throw new Error(`Supabase Storage upload failed (${res.status})`);
  await recordCost("supabase_storage", "bytes", buf.length, 0, { ref: key });
}

export async function saveMedia(buf: Buffer, mime: string, title: string, industry: string, resource?: Resource): Promise<DemoMedia> {
  const id = uid("dm_");
  const file = `${id}.${MEDIA_TYPES[mime]}`;
  let stored = file;
  if (supabaseOn()) {
    await supabasePut(file, buf, mime);
    stored = SB_PREFIX + file;
  } else {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    fs.writeFileSync(path.join(MEDIA_DIR, file), buf);
  }
  const kind = mime.startsWith("video/") ? "video" : "image";
  const res: Resource = kind === "video" ? "video" : resource === "post" ? "post" : "poster";
  await insert("demo_media", { id, title, industry, kind, path: stored, mime, size: buf.length, resource: res, link: "", created_at: now() });
  return (await get<DemoMedia>("SELECT * FROM demo_media WHERE id = ?", id))!;
}

/** A website we built, shown to vendors as a link (nothing is downloaded or stored). */
export async function saveLink(url: string, title: string, industry: string): Promise<DemoMedia> {
  const id = uid("dm_");
  await insert("demo_media", { id, title, industry, kind: "link", path: "", mime: "text/uri-list", size: 0, resource: "website", link: url, created_at: now() });
  return (await get<DemoMedia>("SELECT * FROM demo_media WHERE id = ?", id))!;
}

/** Public URL for media kept in Supabase Storage (the browser loads it straight from Supabase). */
export function remoteMediaUrl(m: DemoMedia) {
  if (!m.path.startsWith(SB_PREFIX) || !env.supabaseUrl) return null;
  return `${env.supabaseUrl}/storage/v1/object/public/${env.supabaseBucket}/${m.path.slice(SB_PREFIX.length)}`;
}

/** Files kept in the app's public folder are referenced as "public:<name>" instead of being copied. */
const PUBLIC_DIR = path.join(process.cwd(), "public");
const PUBLIC_PREFIX = "public:";
export function mediaFile(m: DemoMedia) {
  if (m.path.startsWith(SB_PREFIX)) return null;
  const isPublic = m.path.startsWith(PUBLIC_PREFIX);
  const root = path.resolve(isPublic ? PUBLIC_DIR : MEDIA_DIR);
  const abs = path.resolve(root, isPublic ? m.path.slice(PUBLIC_PREFIX.length) : m.path);
  return abs.startsWith(root + path.sep) && fs.existsSync(abs) ? abs : null;
}
export const mediaView = (m: DemoMedia) => ({
  id: m.id, title: m.title, industry: m.industry, kind: m.kind, resource: resourceOf(m), mime: m.mime, size: m.size, created_at: m.created_at,
  url: m.kind === "link" ? m.link || "" : `/api/media/${m.id}`,
});

/**
 * What a vendor's sample page shows, from the Demo library only: posters, social posts, videos and
 * websites, each kept separate. This business type's own work comes first, then work for any business.
 */
const DEMO_CAP: Record<string, number> = { poster: 6, post: 6, video: 3, website: 3 };
export async function demosFor(industry: string) {
  const rows = await all<DemoMedia>("SELECT * FROM demo_media ORDER BY CASE WHEN industry = ? THEN 0 WHEN industry = 'general' THEN 1 ELSE 2 END, created_at DESC LIMIT 200", industry);
  const per: Record<string, number> = {};
  const out: DemoMedia[] = [];
  for (const m of rows) {
    const r = resourceOf(m);
    if ((per[r] = (per[r] || 0) + 1) > (DEMO_CAP[r] ?? 3)) continue;
    out.push(m);
  }
  return out.map(mediaView);
}
export async function deleteMedia(id: string, userId: string | null = null) {
  const m = await get<DemoMedia>("SELECT * FROM demo_media WHERE id = ?", id);
  if (!m) return;
  if (m.path.startsWith(SB_PREFIX) && supabaseOn()) {
    await fetch(`${env.supabaseUrl}/storage/v1/object/${env.supabaseBucket}/${m.path.slice(SB_PREFIX.length)}`, {
      method: "DELETE", headers: { Authorization: `Bearer ${env.supabaseServiceKey}`, apikey: env.supabaseServiceKey },
    }).catch(() => undefined);
  } else {
    const f = mediaFile(m);
    // Never delete the user's own files in public/: only remove them from the library.
    if (f && !m.path.startsWith(PUBLIC_PREFIX)) fs.unlinkSync(f);
  }
  await audit("user", "media.delete", userId, id, { title: m.title });
  await run("DELETE FROM demo_media WHERE id = ?", id);
}
