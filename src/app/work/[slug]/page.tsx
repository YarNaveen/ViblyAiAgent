import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WORK, workBySlug } from "@/content/work";
import { DemoSite } from "@/components/work/site";

export const dynamicParams = false;
export function generateStaticParams() {
  return WORK.map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const site = workBySlug((await params).slug);
  return { title: site ? `${site.name} · Sample website by Vibly` : "Vibly" };
}

export default async function WorkPage({ params }: { params: Promise<{ slug: string }> }) {
  const site = workBySlug((await params).slug);
  if (!site) notFound();
  return <DemoSite site={site} />;
}
