import { open, body, param, str, HttpError } from "@/lib/api";
import { env } from "@/lib/config";
import { audit, get, insert, now, uid, update } from "@/lib/db";
import { INDUSTRIES } from "@/lib/playbooks";
import { leadByToken } from "@/lib/outreach";

/** A vendor who said yes shares their business details here. The team sees them on the lead. */
export const POST = open(async (req, params) => {
  const lead = leadByToken(param(params, "token"));
  if (!lead) throw new HttpError(404, "This link is no longer valid");
  const b = await body(req);
  const ownerName = str(b.ownerName, 100);
  const businessName = str(b.businessName, 120);
  const email = str(b.email, 200).toLowerCase();
  if (!ownerName || !businessName) throw new HttpError(400, "Please enter your name and business name");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Please enter a valid email");
  if (!str(b.phone, 40) && !str(b.whatsapp, 40) && !email) throw new HttpError(400, "Please give us a phone, WhatsApp or email so we can reach you");
  if (b.consent !== true) throw new HttpError(400, "Please confirm so we can prepare your content");

  const products = (Array.isArray(b.products) ? b.products : []).slice(0, 30)
    .map((p) => ({ name: str((p as Record<string, unknown>)?.name, 120), price: str((p as Record<string, unknown>)?.price, 60), description: str((p as Record<string, unknown>)?.description, 500) }))
    .filter((p) => p.name);
  const data = {
    businessName, ownerName, email, phone: str(b.phone, 40), whatsapp: str(b.whatsapp, 40),
    industry: INDUSTRIES.some((i) => i.id === b.industry) ? String(b.industry) : lead.industry,
    description: str(b.description, 2000), location: str(b.location, 200), address: str(b.address, 300), language: str(b.language, 40) || "English",
    audience: str(b.audience, 500), offer: str(b.offer, 1000), hours: str(b.hours, 200), special: str(b.special, 1000), wants: Array.isArray(b.wants) ? b.wants.filter((w): w is string => typeof w === "string").slice(0, 6) : [],
    products, consentAt: now(),
  };
  const t = now();
  const existing = get<{ id: string }>("SELECT id FROM vendor_details WHERE lead_id = ?", lead.id);
  if (existing) update("vendor_details", existing.id, { data, updated_at: t });
  else insert("vendor_details", { id: uid("vd_"), lead_id: lead.id, data, created_at: t, updated_at: t });
  update("leads", lead.id, { status: "onboarded", updated_at: t });
  audit("system", "vendor.details", null, lead.id);
  return { ok: true, next: env.mainAppUrl || null };
});
