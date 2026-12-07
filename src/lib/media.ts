import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR } from "./config";
import { all, get, insert, now, run, uid } from "./db";

/** Demo videos and images shown to vendors on their personal sample page. */
export const MEDIA_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_MEDIA_BYTES = 200 * 1024 * 1024;
export type DemoMedia = { id: string; title: string; industry: string; kind: "video" | "image"; path: string; mime: string; size: number; created_at: string };

export function saveMedia(buf: Buffer, mime: string, title: string, industry: string): DemoMedia {
  const id = uid("dm_");
  const rel = `${id}.${MEDIA_TYPES[mime]}`;
  fs.writeFileSync(path.join(MEDIA_DIR, rel), buf);
  insert("demo_media", { id, title, industry, kind: mime.startsWith("video/") ? "video" : "image", path: rel, mime, size: buf.length, created_at: now() });
  return get<DemoMedia>("SELECT * FROM demo_media WHERE id = ?", id)!;
}
/** Files kept in the app's public folder are referenced as "public:<name>" instead of being copied. */
const PUBLIC_DIR = path.join(process.cwd(), "public");
const PUBLIC_PREFIX = "public:";
export function mediaFile(m: DemoMedia) {
  const isPublic = m.path.startsWith(PUBLIC_PREFIX);
  const root = path.resolve(isPublic ? PUBLIC_DIR : MEDIA_DIR);
  const abs = path.resolve(root, isPublic ? m.path.slice(PUBLIC_PREFIX.length) : m.path);
  return abs.startsWith(root + path.sep) && fs.existsSync(abs) ? abs : null;
}
export const mediaView = (m: DemoMedia) => ({ id: m.id, title: m.title, industry: m.industry, kind: m.kind, mime: m.mime, size: m.size, created_at: m.created_at, url: `/api/media/${m.id}` });

/** Up to 3 videos for this industry, topped up with general ones. */
export function demosFor(industry: string) {
  const own = all<DemoMedia>("SELECT * FROM demo_media WHERE industry = ? ORDER BY created_at DESC LIMIT 3", industry);
  const extra = own.length < 3 ? all<DemoMedia>("SELECT * FROM demo_media WHERE industry != ? ORDER BY industry = 'general' DESC, created_at DESC LIMIT ?", industry, 3 - own.length) : [];
  return [...own, ...extra].map(mediaView);
}
export function deleteMedia(id: string) {
  const m = get<DemoMedia>("SELECT * FROM demo_media WHERE id = ?", id);
  if (!m) return;
  const f = mediaFile(m);
  // Never delete the user's own files in public/: only remove them from the library.
  if (f && !m.path.startsWith(PUBLIC_PREFIX)) fs.unlinkSync(f);
  insert("audit_logs", { id: uid("al_"), user_id: null, actor: "admin", action: "media.delete", target: id, data: "{}", created_at: now() });
  run("DELETE FROM demo_media WHERE id = ?", id);
}
