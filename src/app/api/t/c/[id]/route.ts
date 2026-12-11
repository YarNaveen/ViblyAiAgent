import { get } from "@/lib/db";
import { baseUrl, renderEmail, type Lead, type LeadMessage } from "@/lib/outreach";
import { linksIn, recordClick } from "@/lib/outreach/tracking";

/**
 * Click tracker: records the click, then sends the reader on to the link.
 * It only redirects to a link that is really in that email, so it can't be used as an open redirect.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const base = baseUrl(req);
  const target = new URL(req.url).searchParams.get("u") || "";
  let dest = base;
  try {
    if (/^lm_[a-z0-9]{10,40}$/i.test(id) && /^https?:\/\//i.test(target)) {
      const m = await get<LeadMessage>("SELECT * FROM lead_messages WHERE id = ?", id);
      const l = m ? await get<Lead>("SELECT * FROM leads WHERE id = ?", m.lead_id) : undefined;
      if (m && l && linksIn(renderEmail(l, m.body, base).plain).includes(target)) {
        dest = target;
        await recordClick(id);
      }
    }
  } catch (e) {
    console.error("[track] click", e);
  }
  return new Response(null, { status: 302, headers: { Location: dest, "Cache-Control": "no-store" } });
}
