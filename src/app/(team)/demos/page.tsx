"use client";
import { useRef, useState } from "react";
import { Clapperboard, HardDrive, Image as ImageIcon, Store, Trash2, Upload, Video } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { Button, Field, Input, PageHeader, Popover, SURFACE, Select, cx, useToast } from "@/components/ui";
import { GRADIENTS, StatCard, StatRow, type Tone } from "@/components/kpi";

const INDUSTRY_TONE: Record<string, Tone> = { jewellery: "amber", restaurant: "rose", fashion: "violet", real_estate: "blue", gym: "green", salon: "rose", general: "blue" };

type Media = { id: string; title: string; industry: string; kind: "video" | "image"; url: string; size: number; created_at: string };
type Data = { media: Media[]; industries: { id: string; label: string }[] };

/** Demo videos and images shown to vendors on their personal sample page (matched by business type). */
export default function DemosPage() {
  const toast = useToast();
  const d = useApi<Data>("/api/media");
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [industry, setIndustry] = useState("general");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [show, setShow] = useState("all");
  const [fileName, setFileName] = useState("");

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return toast("Choose a video or image", "error");
    const form = new FormData();
    form.append("file", file);
    form.append("title", title || file.name.replace(/\.[^.]+$/, ""));
    form.append("industry", industry);
    setBusy(true);
    try {
      await api("/api/media", { form });
      toast("Uploaded", "ok");
      setTitle("");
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
  const used = [...new Set(media.map((m) => m.industry))];
  const shown = show === "all" ? media : media.filter((m) => m.industry === show);
  const mb = (media.reduce((a, m) => a + m.size, 0) / 1048576).toFixed(1);

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-32px)]">
      <PageHeader title="Demo videos" subtitle="Your best work. Each vendor's sample page shows up to 3, matched to their type of business." icon={<Clapperboard className="size-5" />}
        actions={<>
          <Popover width={360} open={adding} onOpenChange={setAdding} trigger={() => <Button variant="dark" icon={<Upload className="size-4" />}>Upload</Button>}>
            <form onSubmit={(e) => void upload(e)} className="space-y-3">
              <p className="text-[13px] font-medium">Add a demo</p>
              <label className="flex cursor-pointer flex-col items-center gap-1 rounded-[10px] border-2 border-dashed border-line bg-slate-50 px-4 py-5 text-center hover:border-blue-300">
                <Upload className="size-5 text-muted" />
                <span className="text-[12.5px]">{fileName || "Choose a video or image"}</span>
                <span className="text-[11px] text-muted">MP4, WebM, JPG, PNG · up to 200 MB</span>
                <input ref={fileRef} type="file" className="hidden" accept="video/mp4,video/webm,image/jpeg,image/png,image/webp" onChange={(e) => setFileName(e.target.files?.[0]?.name || "")} />
              </label>
              <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Biryani reel for Spice Route" /></Field>
              <Field label="Show to">
                <Select value={industry} onChange={(e) => setIndustry(e.target.value)}>
                  {d.data?.industries.map((i) => <option key={i.id} value={i.id}>{i.id === "general" ? "Any business" : i.label}</option>)}
                </Select>
              </Field>
              <Button type="submit" variant="dark" className="w-full" loading={busy} icon={<Upload className="size-4" />}>Upload</Button>
            </form>
          </Popover>
        </>} />

      <StatRow>
        <StatCard icon={<Video />} label="Videos" value={media.filter((m) => m.kind === "video").length} tone="blue" sub="ready to show" />
        <StatCard icon={<ImageIcon />} label="Images" value={media.filter((m) => m.kind === "image").length} tone="violet" sub="posters, photos" />
        <StatCard icon={<Store />} label="Business types covered" value={`${used.filter((u) => u !== "general").length}/${Math.max(0, (d.data?.industries.length ?? 1) - 1)}`} tone="green"
          pct={d.data ? (used.filter((u) => u !== "general").length / Math.max(1, d.data.industries.length - 1)) * 100 : 0} />
        <StatCard icon={<HardDrive />} label="Storage" value={`${mb} MB`} tone="amber" sub={`${media.length} files`} />
      </StatRow>

      <div className={cx("page-in no-scrollbar flex items-center gap-1 overflow-x-auto p-1.5", SURFACE)}>
        {["all", ...used].map((i) => (
          <button key={i} onClick={() => setShow(i)} className={cx("shrink-0 rounded-[10px] px-3.5 py-1.5 text-[12.5px] transition", show === i ? "bg-[#0f1b2d] text-white" : "text-ink/65 hover:bg-slate-100")}>
            {i === "all" ? "All" : i === "general" ? "Any business" : label(i)}<span className="ml-1.5 text-[11px] opacity-60">{i === "all" ? media.length : media.filter((m) => m.industry === i).length}</span>
          </button>
        ))}
      </div>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-2 pt-1">
        {d.data && media.length === 0 && (
          <div className="grid h-full min-h-[300px] place-items-center rounded-[10px] border-2 border-dashed border-line bg-white/70 text-center">
            <div><Clapperboard className="mx-auto size-8 text-muted/50" /><p className="mt-2 font-medium">No demo videos yet</p><p className="max-w-sm text-[13px] text-muted">Upload 3–6 of your best promo videos. Use work you made and have the right to show.</p>
              <Button variant="dark" className="mt-3" icon={<Upload className="size-4" />} onClick={() => setAdding(true)}>Upload the first one</Button></div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {shown.map((m) => (
            <div key={m.id} className={cx("group page-in overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-24px_rgba(30,64,175,0.55)]", SURFACE)}>
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.kind === "video" ? <video src={`${m.url}#t=0.3`} controls preload="metadata" className="aspect-[4/5] w-full bg-black object-cover" /> : <img src={m.url} alt={m.title} className="aspect-[4/5] w-full object-cover" />}
                <span className="absolute left-2 top-2 rounded-[10px] bg-black/55 px-2 py-0.5 text-[10.5px] font-medium uppercase text-white backdrop-blur">{m.kind}</span>
                <button onClick={() => void remove(m.id)} className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-white/90 text-muted opacity-0 shadow transition hover:text-red-600 group-hover:opacity-100" aria-label="Delete"><Trash2 className="size-3.5" /></button>
              </div>
              <div className="px-3 py-2.5">
                <p className="truncate text-[13px] font-medium">{m.title}</p>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-muted"><span className={cx("size-2 shrink-0 rounded-full bg-gradient-to-r", GRADIENTS[INDUSTRY_TONE[m.industry] || "blue"].bar)} />{m.industry === "general" ? "Any business" : label(m.industry)} · {(m.size / 1048576).toFixed(1)} MB</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
