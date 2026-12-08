import { open, body, param, str, HttpError } from "@/lib/api";
import { env } from "@/lib/config";
import { audit, get, insert, now, uid, update } from "@/lib/db";
import { INDUSTRIES } from "@/lib/playbooks";
import { leadByToken } from "@/lib/outreach";
import { normalizePhone } from "@/lib/channels";
import { clientIp, hit } from "@/lib/rate-limit";
import { CONSENT_TEXT, consentText } from "@/lib/consent";

/** A vendor who said yes shares their business details here. The team sees them on the lead. */
export const POST = open(async (req, params) => {
  const ip = clientIp(req);
  if (!(await hit(`join:${ip}`, 20, 3600))) throw new HttpError(429, "Too many submissions. Please try again later.");
  const lead = await leadByToken(param(params, "token"));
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
  const t = now();
  const data = {
    businessName, ownerName, email, phone: str(b.phone, 40), whatsapp: str(b.whatsapp, 40),
    industry: INDUSTRIES.some((i) => i.id === b.industry) ? String(b.industry) : lead.industry,
    description: str(b.description, 2000), location: str(b.location, 200), address: str(b.address, 300), language: str(b.language, 40) || "English",
    audience: str(b.audience, 500), offer: str(b.offer, 1000), hours: str(b.hours, 200), special: str(b.special, 1000), wants: Array.isArray(b.wants) ? b.wants.filter((w): w is string => typeof w === "string").slice(0, 6) : [],
    products, consentAt: t, whatsappOptIn: b.whatsappOptIn === true,
  };
  const existing = await get<{ id: string }>("SELECT id FROM vendor_details WHERE lead_id = ?", lead.id);
  if (existing) await update("vendor_details", existing.id, { data, updated_at: t });
  else await insert("vendor_details", { id: uid("vd_"), lead_id: lead.id, data, created_at: t, updated_at: t });

  // Consent records: what they agreed to, the exact wording, when and from where.
  await insert("consents", { id: uid("cn_"), lead_id: lead.id, channel: "details", address: email || data.phone || data.whatsapp, basis: "opt_in", text_version: CONSENT_TEXT.details.version, text: consentText("details", env.outreachCompany), ip, captured_at: t });
  const wa = normalizePhone(data.whatsapp || data.phone);
  if (data.whatsappOptIn && wa) {
    await insert("consents", { id: uid("cn_"), lead_id: lead.id, channel: "whatsapp", address: wa, basis: "opt_in", text_version: CONSENT_TEXT.whatsapp.version, text: consentText("whatsapp", env.outreachCompany), ip, captured_at: t });
  }
  await update("leads", lead.id, { status: "onboarded", ...(wa ? { whatsapp: wa } : {}), updated_at: t });
  await audit("system", "vendor.details", null, lead.id, { whatsappOptIn: data.whatsappOptIn });
  return { ok: true, next: env.mainAppUrl || null };
});
