import { recordOpen } from "@/lib/outreach/tracking";

/** 1x1 transparent GIF: the email open tracker. Always returns the image, even for an unknown id. */
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    await recordOpen(String(id || "").replace(/\.gif$/i, ""));
  } catch (e) {
    console.error("[track] open", e);
  }
  return new Response(new Uint8Array(GIF), {
    headers: {
      "Content-Type": "image/gif",
      "Content-Length": String(GIF.length),
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}
