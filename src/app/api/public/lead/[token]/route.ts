import { open, body, param, HttpError } from "@/lib/api";
import { env } from "@/lib/config";
import { audit, now, parseJson, update } from "@/lib/db";
import { leadByToken } from "@/lib/outreach";
import { demosFor } from "@/lib/media";

/** Public data for the personalised sample page and the sign-up form (token = capability link). */
export const GET = open((_req, params) => {
  const l = leadByToken(param(params, "token"));
  if (!l) throw new HttpError(404, "This link is no longer valid");
  return {
    lead: {
      name: l.name.replace(/ \(sample\)$/, ""), category: l.category, industry: l.industry, area: l.area, address: l.address, phone: l.phone,
      email: l.email, website: l.website, pitch: parseJson(l.pitch, {}), status: l.status, demo: Boolean(l.demo),
    },
    company: env.outreachCompany,
    demos: demosFor(l.industry),
  };
});

export const POST = open(async (req, params) => {
  const l = leadByToken(param(params, "token"));
  if (!l) throw new HttpError(404, "This link is no longer valid");
  const b = await body(req);
  if (b.action === "interested") {
    if (["new", "drafted", "contacted", "replied", "not_interested"].includes(l.status)) update("leads", l.id, { status: "interested", updated_at: now() });
    audit("system", "leads.interested", null, l.id, { via: "sample_page" });
    return { ok: true, next: `/join/${l.token}` };
  }
  throw new HttpError(400, "Unknown action");
});
