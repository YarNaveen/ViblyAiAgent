import { authed, HttpError } from "@/lib/api";
import { suggestPlaces } from "@/lib/places";

/** City and area suggestions for Discovery. ?q=hyd&country=India */
export const GET = authed(async ({ req }) => {
  const u = new URL(req.url);
  try {
    return { places: await suggestPlaces(u.searchParams.get("q") || "", u.searchParams.get("country") || "India", u.searchParams.get("state") || "") };
  } catch (e) {
    throw new HttpError(503, e instanceof Error ? e.message : "Place search is busy");
  }
});
