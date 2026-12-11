import { authed, HttpError } from "@/lib/api";
import { can } from "@/lib/rbac";
import { all, audit } from "@/lib/db";
import { MAX_MEDIA_BYTES, MEDIA_TYPES, RESOURCES, mediaView, saveLink, saveMedia, sniffMime, type DemoMedia, type Resource } from "@/lib/media";
import { safeUrl } from "@/lib/web";
import { INDUSTRIES } from "@/lib/playbooks";

/** One shared Demo library: everyone who logs in sees it; only the owner or an admin changes it. */
export const GET = authed(async ({ user }) => ({
  media: (await all<DemoMedia>("SELECT * FROM demo_media ORDER BY created_at DESC")).map(mediaView),
  industries: INDUSTRIES, resources: RESOURCES, canEdit: can(user.role, "media"),
}));

/**
 * Add a demo resource (multipart: resource, title, industry, and either file or url).
 * Videos, posters and social posts are uploaded files; a website is a link.
 */
export const POST = authed(async ({ req, user }) => {
  const form = await req.formData();
  const resource = (RESOURCES.some((r) => r.id === form.get("resource")) ? form.get("resource") : "") as Resource | "";
  const industryRaw = String(form.get("industry") || "general");
  const industryId = INDUSTRIES.some((i) => i.id === industryRaw) ? industryRaw : "general";
  if (resource === "website") {
    const url = safeUrl(String(form.get("url") || ""));
    if (!url) throw new HttpError(400, "Enter the website's full address, starting with https://");
    const title = String(form.get("title") || url.hostname).slice(0, 120);
    const m = await saveLink(url.toString(), title, industryId);
    await audit("user", "media.link", user.id, m.id, { title, url: url.toString() });
    return { media: mediaView(m) };
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a file");
  if (!MEDIA_TYPES[file.type]) throw new HttpError(400, "Use MP4, WebM, JPG, PNG or WebP");
  if (file.size > MAX_MEDIA_BYTES) throw new HttpError(400, "File is larger than 200 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  // Trust the file's bytes, not the name or browser-supplied type.
  const real = sniffMime(buf);
  if (!real || real !== file.type) throw new HttpError(400, "That file's contents don't match its type. Use a real MP4, WebM, JPG, PNG or WebP.");
  const industry = String(form.get("industry") || "general");
  const title = String(form.get("title") || file.name).slice(0, 120);
  const m = await saveMedia(buf, real, title, INDUSTRIES.some((i) => i.id === industry) ? industry : "general", resource || undefined);
  await audit("user", "media.upload", user.id, m.id, { title, size: m.size });
  return { media: mediaView(m) };
}, "media");
