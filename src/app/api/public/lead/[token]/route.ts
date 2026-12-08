import { open, body, param, HttpError } from "@/lib/api";
import { env } from "@/lib/config";
import { audit, now, parseJson, update } from "@/lib/db";
import { waLink } from "@/lib/channels";
import { leadByToken } from "@/lib/outreach";
import { demosFor } from "@/lib/media";
import { clientIp, hit } from "@/lib/rate-limit";

/** Public data for the personalised sample page and the sign-up form (token = capability link). */
export const GET = open(async (req, params) => {
  if (!(await hit(`public:${clientIp(req)}`, 300, 600))) throw new HttpError(429, "Too many requests. Please try again shortly.");
  const l = await leadByToken(param(params, "token"));
  if (!l) throw new HttpError(404, "This link is no longer valid");
  const name = l.name.replace(/ \(sample\)$/, "");
  return {
    lead: {
      name, category: l.category, industry: l.industry, area: l.area, address: l.address, phone: l.phone,
      email: l.email, website: l.website, pitch: parseJson(l.pitch, {}), status: l.status, demo: Boolean(l.demo),
    },
    company: env.outreachCompany,
    demos: await demosFor(l.industry),
    // Free click-to-chat: the business messages us first (no paid template needed).
    whatsapp: env.whatsappNumber ? waLink(env.whatsappNumber, `Hi ${env.outreachCompany}, this is ${name}. I saw my free sample. (ref ${l.token.slice(0, 8)})`) : "",
  };
});

export const POST = open(async (req, params) => {
  if (!(await hit(`public:${clientIp(req)}`, 300, 600))) throw new HttpError(429, "Too many requests. Please try again shortly.");
  const l = await leadByToken(param(params, "token"));
  if (!l) throw new HttpError(404, "This link is no longer valid");
  const b = await body(req);
  if (b.action === "interested") {
    if (["new", "drafted", "contacted", "replied", "not_interested"].includes(l.status)) await update("leads", l.id, { status: "interested", updated_at: now() });
    await audit("system", "leads.interested", null, l.id, { via: "sample_page" });
    return { ok: true, next: `/join/${l.token}` };
  }
  throw new HttpError(400, "Unknown action");
});
