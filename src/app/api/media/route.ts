import { authed, HttpError } from "@/lib/api";
import { all } from "@/lib/db";
import { MAX_MEDIA_BYTES, MEDIA_TYPES, mediaView, saveMedia, type DemoMedia } from "@/lib/media";
import { INDUSTRIES } from "@/lib/playbooks";

export const GET = authed(() => ({ media: all<DemoMedia>("SELECT * FROM demo_media ORDER BY created_at DESC").map(mediaView), industries: INDUSTRIES }));

/** Upload a demo video or image (multipart: file, title, industry). */
export const POST = authed(async ({ req }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a file");
  if (!MEDIA_TYPES[file.type]) throw new HttpError(400, "Use MP4, WebM, JPG, PNG or WebP");
  if (file.size > MAX_MEDIA_BYTES) throw new HttpError(400, "File is larger than 200 MB");
  const industry = String(form.get("industry") || "general");
  const title = String(form.get("title") || file.name).slice(0, 120);
  const m = saveMedia(Buffer.from(await file.arrayBuffer()), file.type, title, INDUSTRIES.some((i) => i.id === industry) ? industry : "general");
  return { media: mediaView(m) };
});
