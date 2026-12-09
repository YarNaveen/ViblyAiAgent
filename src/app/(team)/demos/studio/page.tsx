"use client";
import { useRef, useState } from "react";
import { PosterCanvas, SAMPLE_DATA, exportPoster } from "@/components/poster/engine";
import { DEMO_POSTERS, type DemoPosterSpec } from "@/content/demo-posters";
import { px } from "@/content/work";
import { Button, PageHeader } from "@/components/ui";

/**
 * Development tool: renders the sample posters and social posts (src/content/demo-posters.ts)
 * at full size and saves them (as JPEG) to public/demo-posters, registering each in the Demo library.
 * The save endpoint is disabled in production.
 */
export default function PosterStudio() {
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const say = (s: string) => setLog((l) => [...l, s]);

  const save = async (p: DemoPosterSpec) => {
    const node = refs.current[p.file];
    if (!node) throw new Error("not rendered");
    const blob = await exportPoster(node, p.format, "png");
    const form = new FormData();
    form.append("file", p.file);
    form.append("image", blob, `${p.file}.png`);
    const res = await fetch("/api/media/studio", { method: "POST", body: form });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || res.status);
    return j as { size: number; updated: boolean };
  };
  const all = async () => {
    setBusy(true);
    setLog([]);
    let ok = 0;
    for (const p of DEMO_POSTERS) {
      try {
        const have = await fetch(`/demo-posters/${p.file}.jpg`, { method: "HEAD", cache: "no-store" });
        if (have.ok) { ok++; say(`• ${p.file} already saved`); continue; }
        const r = await Promise.race([save(p), new Promise<never>((_, no) => setTimeout(() => no(new Error("timed out")), 60000))]);
        ok++;
        say(`✓ ${p.file} (${Math.round(r.size / 1024)} KB${r.updated ? ", updated" : ""})`);
      } catch (e) {
        say(`✗ ${p.file}: ${e instanceof Error ? e.message : e}`);
      }
    }
    say(`Done: ${ok} of ${DEMO_POSTERS.length} saved.`);
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Poster studio" subtitle="Development tool: renders the sample posters and social posts and adds them to the Demo tab."
        actions={<Button loading={busy} onClick={() => void all()}>Save all {DEMO_POSTERS.length}</Button>} />
      {log.length > 0 && <pre id="studio-log" className="max-h-60 overflow-auto rounded-[10px] bg-slate-900 p-3 text-[12px] text-slate-100">{log.join("\n")}</pre>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
        {DEMO_POSTERS.map((p) => {
          const photo = px(p.photo, 1080);
          return (
            <div key={p.file} className="space-y-1">
              <PosterCanvas ref={(el) => { refs.current[p.file] = el; }} template={p.template} format={p.format}
                data={SAMPLE_DATA({ ...p.data, backgroundUrl: photo, productUrl: photo, logoUrl: null })} />
              <p className="truncate text-[11px] text-muted">{p.industry} · {p.resource} · {p.file}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
