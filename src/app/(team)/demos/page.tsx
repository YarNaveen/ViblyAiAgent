"use client";
import { useRef, useState } from "react";
import { Clapperboard, ExternalLink, Globe, Image as ImageIcon, LayoutGrid, Megaphone, Trash2, Upload, Video } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { Button, Field, Input, PageHeader, Popover, SURFACE, Select, cx, useToast } from "@/components/ui";
import { GRADIENTS, StatCard, StatRow, type Tone } from "@/components/kpi";

const INDUSTRY_TONE: Record<string, Tone> = { jewellery: "amber", restaurant: "rose", fashion: "violet", real_estate: "blue", gym: "green", salon: "rose", cafe: "amber", furniture: "amber", healthcare: "green", travel: "blue", media: "violet", education: "blue", general: "blue" };

type ResourceId = "video" | "poster" | "post" | "website";
type Media = { id: string; title: string; industry: string; kind: "video" | "image" | "link"; resource: ResourceId; url: string; size: number; created_at: string };
type Data = { media: Media[]; industries: { id: string; label: string }[] };

const RESOURCE: { id: ResourceId; label: string; plural: string; hint: string; accept: string }[] = [
  { id: "video", label: "Video", plural: "Videos", hint: "MP4 or WebM · up to 200 MB", accept: "video/mp4,video/webm" },
  { id: "poster", label: "Poster", plural: "Posters", hint: "JPG, PNG or WebP · up to 200 MB", accept: "image/jpeg,image/png,image/webp" },
  { id: "post", label: "Social post", plural: "Social posts", hint: "JPG, PNG or WebP (or a short MP4)", accept: "image/jpeg,image/png,image/webp,video/mp4" },
  { id: "website", label: "Website", plural: "Websites", hint: "A live website you built", accept: "" },
];

/** Demo resources (videos, posters, social posts, websites) shown to vendors on their sample page, matched by business type. */
export default function DemosPage() {
  const toast = useToast();
  const d = useApi<Data>("/api/media");
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [industry, setIndustry] = useState("general");
  const [resource, setResource] = useState<ResourceId>("video");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [show, setShow] = useState("all");
  const [fileName, setFileName] = useState("");

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = new FormData();
    form.append("resource", resource);
    form.append("industry", industry);
    if (resource === "website") {
      if (!link.trim()) return toast("Enter the website address", "error");
      form.append("url", link.trim());
      form.append("title", title);
    } else {
      const file = fileRef.current?.files?.[0];
      if (!file) return toast("Choose a file", "error");
      form.append("file", file);
      form.append("title", title || file.name.replace(/\.[^.]+$/, ""));
    }
    setBusy(true);
    try {
      await api("/api/media", { form });
      toast("Added", "ok");
      setTitle("");
      setLink("");
      setFileName("");
      setAdding(false);
      if (fileRef.current) fileRef.current.value = "";
      void d.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    await api(`/api/media/${id}`, { method: "DELETE" }).catch(() => null);
    void d.reload();
  };
  const label = (id: string) => d.data?.industries.find((i) => i.id === id)?.label || id;

  const media = d.data?.media || [];
  const shown = show === "all" ? media : media.filter((m) => m.resource === show);
  const count = (r: ResourceId) => media.filter((m) => m.resource === r).length;
  const kind = RESOURCE.find((r) => r.id === resource)!;

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-32px)]">
      <PageHeader title="Demo" subtitle="Your best work: videos, posters, social posts and websites. Each vendor's sample page shows up to 6, matched to their type of business." icon={<Clapperboard className="size-5" />}
        actions={<>
          <Popover width={380} open={adding} onOpenChange={setAdding} trigger={() => <Button variant="dark" icon={<Upload className="size-4" />}>Add demo</Button>}>
            <form onSubmit={(e) => void upload(e)} className="space-y-3">
              <p className="text-[13px] font-medium">Add a demo</p>
              <div className="grid grid-cols-4 gap-1 rounded-[10px] bg-slate-100 p-1">
                {RESOURCE.map((r) => (
                  <button key={r.id} type="button" onClick={() => { setResource(r.id); setFileName(""); if (fileRef.current) fileRef.current.value = ""; }}
                    className={cx("rounded-[8px] px-1.5 py-1.5 text-[11.5px] transition", resource === r.id ? "bg-white font-medium text-ink shadow-sm" : "text-muted hover:text-ink")}>{r.label}</button>
                ))}
              </div>
              {resource === "website" ? (
                <Field label="Website address"><Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://spiceroute.in" inputMode="url" /></Field>
              ) : (
                <label className="flex cursor-pointer flex-col items-center gap-1 rounded-[10px] border-2 border-dashed border-line bg-slate-50 px-4 py-5 text-center hover:border-blue-300">
                  <Upload className="size-5 text-muted" />
                  <span className="text-[12.5px]">{fileName || `Choose a ${kind.label.toLowerCase()} file`}</span>
                  <span className="text-[11px] text-muted">{kind.hint}</span>
                  <input ref={fileRef} type="file" className="hidden" accept={kind.accept} onChange={(e) => setFileName(e.target.files?.[0]?.name || "")} />
                </label>
              )}
              <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={resource === "website" ? "Spice Route restaurant website" : resource === "video" ? "Biryani reel for Spice Route" : "Diwali offer poster"} /></Field>
              <Field label="Show to">
                <Select value={industry} onChange={(e) => setIndustry(e.target.value)}>
                  {d.data?.industries.map((i) => <option key={i.id} value={i.id}>{i.id === "general" ? "Any business" : i.label}</option>)}
                </Select>
              </Field>
              <Button type="submit" variant="dark" className="w-full" loading={busy} icon={resource === "website" ? <Globe className="size-4" /> : <Upload className="size-4" />}>{resource === "website" ? "Add website" : "Upload"}</Button>
            </form>
          </Popover>
        </>} />

      <StatRow>
        <StatCard icon={<Video />} label="Videos" value={count("video")} tone="blue" sub="reels, promos" />
        <StatCard icon={<ImageIcon />} label="Posters" value={count("poster")} tone="violet" sub="offers, festivals" />
        <StatCard icon={<Megaphone />} label="Social posts" value={count("post")} tone="rose" sub="Instagram, WhatsApp" />
        <StatCard icon={<Globe />} label="Websites" value={count("website")} tone="green" sub="live sites we built" />
      </StatRow>

      <div className={cx("page-in no-scrollbar flex items-center gap-1 overflow-x-auto p-1.5", SURFACE)}>
        {(["all", ...RESOURCE.map((r) => r.id)] as const).map((i) => (
          <button key={i} onClick={() => setShow(i)} className={cx("flex shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 py-1.5 text-[12.5px] transition", show === i ? "bg-[#0f1b2d] text-white" : "text-ink/65 hover:bg-slate-100")}>
            {i === "all" && <LayoutGrid className="size-3.5" />}{i === "all" ? "All" : RESOURCE.find((r) => r.id === i)!.plural}<span className="ml-0.5 text-[11px] opacity-60">{i === "all" ? media.length : count(i)}</span>
          </button>
        ))}
      </div>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-2 pt-1">
        {d.data && media.length === 0 && (
          <div className="grid h-full min-h-[300px] place-items-center rounded-[10px] border-2 border-dashed border-line bg-white/70 text-center">
            <div><Clapperboard className="mx-auto size-8 text-muted/50" /><p className="mt-2 font-medium">No demos yet</p><p className="max-w-sm text-[13px] text-muted">Add your best work: a few videos, posters, social posts and websites. Use work you made and have the right to show.</p>
              <Button variant="dark" className="mt-3" icon={<Upload className="size-4" />} onClick={() => setAdding(true)}>Upload the first one</Button></div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {shown.map((m) => (
            <div key={m.id} className={cx("group page-in overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-24px_rgba(30,64,175,0.55)]", SURFACE)}>
              <div className="relative">
                {m.kind === "video" ? <video src={`${m.url}#t=0.3`} controls preload="metadata" className="aspect-[4/5] w-full bg-black object-cover" />
                  : m.kind === "link" ? (
                    <a href={m.url} target="_blank" rel="noopener noreferrer" className="relative flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-emerald-50 to-sky-50 p-4 text-center">
                      {sitePreview(m.url) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={sitePreview(m.url)} alt={m.title} className="absolute inset-0 size-full object-cover object-top" loading="lazy" />
                      ) : <><Globe className="size-9 text-emerald-600" /><span className="break-all text-[12px] text-ink/80">{m.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span></>}
                      <span className={cx("flex items-center gap-1 text-[11.5px] font-medium", sitePreview(m.url) ? "absolute inset-x-2 bottom-2 justify-center rounded-[10px] bg-white/95 py-1.5 text-emerald-700 shadow" : "text-emerald-700")}>Open website<ExternalLink className="size-3" /></span>
                    </a>
                  ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url} alt={m.title} className="aspect-[4/5] w-full object-cover" />
                )}
                <span className="absolute left-2 top-2 rounded-[10px] bg-black/55 px-2 py-0.5 text-[10.5px] font-medium uppercase text-white backdrop-blur">{RESOURCE.find((r) => r.id === m.resource)?.label || m.kind}</span>
                <button onClick={() => void remove(m.id)} className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-white/90 text-muted opacity-0 shadow transition hover:text-red-600 group-hover:opacity-100 [@media(hover:none)]:opacity-100" aria-label="Delete"><Trash2 className="size-3.5" /></button>
              </div>
              <div className="px-3 py-2.5">
                <p className="truncate text-[13px] font-medium">{m.title}</p>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-muted"><span className={cx("size-2 shrink-0 rounded-full bg-gradient-to-r", GRADIENTS[INDUSTRY_TONE[m.industry] || "blue"].bar)} />{m.industry === "general" ? "Any business" : label(m.industry)}{m.size ? ` · ${(m.size / 1048576).toFixed(1)} MB` : ""}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Our own sample websites have a screenshot in /sample-websites/previews: show it on the card. */
function sitePreview(url: string) {
  const slug = url.match(/\/sample-websites\/([a-z-]+)\/?/)?.[1];
  return slug && slug !== "previews" ? `/sample-websites/previews/${slug}.jpg` : "";
}
