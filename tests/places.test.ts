import { describe, expect, it } from "vitest";
import { localPlaces, parsePhoton, photonUrl } from "../src/lib/places-core";

const f = (name: string, type: string, state: string, countrycode = "IN", county = "") => ({ properties: { name, type, state, countrycode, county } });

describe("city / area suggestions", () => {
  it("keeps places in the chosen country, cities first, no duplicates", () => {
    const out = parsePhoton({ features: [f("Hyderguda", "locality", "Telangana"), f("Hyderabad", "city", "Telangana", "IN", "Bahadurpura mandal"), f("Hyderabad", "city", "Sindh", "PK"), f("Hyderabad", "city", "Telangana"), f("حیدرآباد", "city", "Sindh", "PK")] }, "hyd");
    expect(out.map((p) => p.name)).toEqual(["Hyderabad", "Hyderguda"]);
    expect(out[0]).toMatchObject({ kind: "city", state: "Telangana", label: "Bahadurpura, Telangana" });
    expect(out[1].kind).toBe("area");
  });
  it("returns nothing for a name that doesn't exist", () => {
    expect(parsePhoton({ features: [] }, "fsjbbfcshb")).toEqual([]);
    expect(localPlaces("fsjbbfcshb")).toEqual([]);
  });
  it("has a built-in fallback for major Indian cities", () => {
    expect(localPlaces("hyd")[0]).toMatchObject({ name: "Hyderabad", state: "Telangana" });
    expect(localPlaces("hyd", "UK")).toEqual([]);
  });
  it("asks only for places, inside India", () => {
    const u = new URL(photonUrl(" hyd ", "India"));
    expect(u.searchParams.get("q")).toBe("hyd");
    expect(u.searchParams.get("bbox")).toBe("68.1,6.5,97.4,35.7");
    expect(u.searchParams.getAll("layer")).toContain("city");
  });
});
