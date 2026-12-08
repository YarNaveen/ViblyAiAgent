"use client";
import type { WorkSite } from "@/content/work";
import { HomeSite } from "./sites/home";
import { FurnitureSite } from "./sites/furniture";
import { ClinicSite } from "./sites/clinic";
import { PortfolioSite } from "./sites/portfolio";
import { RestaurantSite } from "./sites/restaurant";
import { CafeSite } from "./sites/cafe";
import { FashionSite } from "./sites/fashion";

/** Each sample business has its own complete design. */
const DESIGNS: Record<string, (p: { site: WorkSite }) => React.ReactElement> = {
  "home-interiors": HomeSite,
  furniture: FurnitureSite,
  "health-clinic": ClinicSite,
  portfolio: PortfolioSite,
  restaurant: RestaurantSite,
  cafe: CafeSite,
  fashion: FashionSite,
};

export function DemoSite({ site }: { site: WorkSite }) {
  const Design = DESIGNS[site.slug] ?? HomeSite;
  return <Design site={site} />;
}
