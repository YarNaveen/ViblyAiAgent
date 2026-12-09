import fs from "node:fs";
import path from "node:path";
import { authed, HttpError } from "@/lib/api";
import { audit, get, insert, now, run, uid, update } from "@/lib/db";
import { sniffMime } from "@/lib/media";
import { DEMO_POSTERS } from "@/content/demo-posters";

/**
 * Development only: saves a sample poster (JPEG) rendered by /demos/studio into public/demo-posters and
 * registers it in the Demo library (as a "public:" file, so it ships with the app and works on
 * every host). Disabled in production: there the files are already part of the deploy.
 */
export const POST = authed(async ({ req, user }) => {
  if (process.env.NODE_ENV === "production") throw new HttpError(404, "Not found");
  const form = await req.formData();
  const spec = DEMO_POSTERS.find((p) => p.file === String(form.get("file") || ""));
  if (!spec) throw new HttpError(400, "Unknown poster");
  const file = form.get("image");
  if (!(file instanceof File)) throw new HttpError(400, "No image");
  const png = Buffer.from(await file.arrayBuffer());
  if (sniffMime(png) !== "image/png") throw new HttpError(400, "Not a PNG");
  // PNG posters are ~2 MB; a good JPEG is ~10x smaller and loads fast on phones.
  const sharp = (await import("sharp")).default;
  const buf = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  // Remove an earlier PNG version of this poster (files were too large).
  const oldRel = `demo-posters/${spec.file}.png`;
  await run("DELETE FROM demo_media WHERE path = ?", `public:${oldRel}`);
  fs.rmSync(path.join(process.cwd(), "public", oldRel), { force: true });
  const rel = `demo-posters/${spec.file}.jpg`;
  const abs = path.join(process.cwd(), "public", rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buf);
  const stored = `public:${rel}`;
  const existing = await get<{ id: string }>("SELECT id FROM demo_media WHERE path = ?", stored);
  if (existing) await update("demo_media", existing.id, { title: spec.title, industry: spec.industry, resource: spec.resource, size: buf.length });
  else await insert("demo_media", { id: uid("dm_"), title: spec.title, industry: spec.industry, kind: "image", path: stored, mime: "image/jpeg", size: buf.length, resource: spec.resource, created_at: now() });
  await audit("user", "media.studio", user.id, undefined, { file: rel, size: buf.length });
  return { ok: true, file: rel, size: buf.length, updated: Boolean(existing) };
}, "media");
