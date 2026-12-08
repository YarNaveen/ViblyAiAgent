"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronRight, MessageCircle, Power, Radar, RotateCcw, Send, Sparkles, Square, Target, UserCheck } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { ASSISTANT, AssistantChat, ChatMenu, Orb, Typewriter, aiLabel, awakeStore, useAiStatus, useVoice, type Card, type OrbState } from "@/components/assistant";
import { Button, SURFACE, cx } from "@/components/ui";
import { GRADIENTS, type Tone } from "@/components/kpi";

type Briefing = {
  assistant: string; hello: string; intro: string; overview: string; systemsLine: string; todo: string; speak: string;
  stats: { label: string; value: number; sub: string }[];
  pipeline: { label: string; value: number }[];
  priorities: Card[];
  systems: { key: string; label: string; ok: boolean; on: string; off: string }[];
  jobs: { id: string; name: string; status: string; added: number; found: number }[];
  suggestions: string[];
};

// Loading steps of this page (they really happen: the briefing and status requests). The AI line shows the real state.
const BOOT = [`Starting ${ASSISTANT}`, "Reading today's activity", "Checking the outreach pipeline", "Checking connected services"];
const STAT_ICONS = [Radar, Target, Send, MessageCircle, Sparkles, UserCheck];
const STAT_TONES: Tone[] = ["blue", "green", "violet", "amber", "rose", "green"];
const STEPS: [string, string, string][] = [
  ["Discover", "I search local businesses by area and category. Nothing is sent: they land in Vendors for you to review.", "/discovery"],
  ["Research", "I read each business's public listing and website and write an opportunity report, marking verified vs assumed.", "/leads"],
  ["Write", "I write a short, honest first message with free sample posters and your demo work (videos, posters, posts, websites).", "/leads"],
  ["Wait for you", "Nothing is sent until you approve. First emails are capped per day and include an unsubscribe link.", "/leads?status=drafted"],
  ["Answer replies", "I answer with your real prices, send the details form, stop when asked and flag anything unclear.", "/leads?status=attention"],
  ["Collect details", "Vendors share products, prices, offers and contacts. You see them on the vendor and can download them.", "/leads?status=onboarded"],
];

/** Assistant: a chat-first console with the AI assistant, plus a compact briefing panel. */
export default function HomePage() {
  const hour = new Date().getHours();
  const b = useApi<Briefing>(`/api/assistant/briefing?hour=${hour}`);
  const awake = awakeStore.use();
  const [booting, setBooting] = useState(false);
  const [bootStep, setBootStep] = useState(0);
  const [orb, setOrb] = useState<OrbState>("idle");
  const [replay, setReplay] = useState(0);
  const [chatKey, setChatKey] = useState(0);
  const [saved, setSaved] = useState(0);
  const onSaved = useCallback(() => setSaved((n) => n + 1), []);
  const [faq, setFaq] = useState<number | null>(null);
  const voice = useVoice();
  const ai = useAiStatus();
  const face: OrbState = voice.state !== "idle" ? voice.state : booting ? "working" : !awake ? "sleeping" : orb;

  const wake = useCallback(() => {
    setBooting(true);
    let i = 0;
    const t = setInterval(() => {
      i++;
      setBootStep(i);
      if (i >= BOOT.length) {
        clearInterval(t);
        setTimeout(() => {
          awakeStore.set(true);
          setBooting(false);
          if (b.data) voice.speak(b.data.speak);
          else void api<Briefing>(`/api/assistant/briefing?hour=${new Date().getHours()}`).then((fresh) => { b.setData(fresh); voice.speak(fresh.speak); }).catch(() => {});
        }, 350);
      }
    }, 320);
  }, [b, voice]);

  const briefAgain = async () => {
    const fresh = await api<Briefing>(`/api/assistant/briefing?hour=${new Date().getHours()}`);
    b.setData(fresh);
    setReplay((r) => r + 1);
    voice.speak(fresh.speak);
  };
  const d = b.data;

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-32px)] lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* Console */}
      <section className={cx("page-in relative flex min-h-[560px] flex-col overflow-hidden", SURFACE)}>
        <div className="flex items-center gap-4 border-b border-line bg-gradient-to-r from-sky-50/80 via-white to-white px-5 py-3">
          <Orb state={face} size={64} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[17px] font-semibold">{ASSISTANT}<span className={cx("rounded-[10px] px-2 py-0.5 text-[10.5px] font-medium", awake ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-muted")}>{awake ? "online" : booting ? "starting" : "asleep"}</span>{ai.data && <span title={ai.data.message} className={cx("rounded-[10px] px-2 py-0.5 text-[10.5px] font-medium", ai.data.state === "ready" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>{aiLabel(ai.data)}</span>}</p>
            <p className="truncate text-[12.5px] text-muted">{awake && d ? <Typewriter key={`h${replay}`} text={d.hello} speed={35} /> : ai.data?.state === "ready" ? "Your AI outreach agent. Type or speak." : "Outreach assistant. Type or speak."}</p>
          </div>
          {awake && <ChatMenu refreshKey={saved} onSwitch={() => setChatKey((k) => k + 1)} />}
          {awake && <Button size="sm" variant="secondary" icon={<RotateCcw className="size-3.5" />} onClick={() => void briefAgain()}>Brief me</Button>}
          {voice.state === "speaking" && <Button size="sm" variant="ghost" icon={<Square className="size-3.5" />} onClick={voice.stop}>Stop</Button>}
        </div>

        {awake ? (
          <AssistantChat key={`${chatKey}-${replay}`} className="min-h-0 flex-1 px-5 pb-4 pt-3" onState={setOrb} suggestions={d?.suggestions || []} onSaved={onSaved}
            initial={[{ role: "assistant", text: d ? `${d.overview} ${d.todo} Ask me for a status report, tell me to find businesses, or ask how anything works.` : "Ask me for a status report, tell me to find businesses, or ask how anything works." }]} />
        ) : (
          <div className="grid flex-1 place-items-center bg-[radial-gradient(60%_60%_at_50%_40%,#eef4ff_0%,#ffffff_70%)] p-8 text-center">
            <div className="flex flex-col items-center">
              <Orb state={face} size={190} />
              <p className="mt-6 text-[20px] font-semibold">{booting ? "Waking up…" : `${ASSISTANT} is asleep`}</p>
              <p className="mt-1 max-w-sm text-[13.5px] text-muted">Wake {ASSISTANT} for a spoken briefing on today&apos;s outreach. Turn your sound on.</p>
              {booting ? (
                <div className="mt-5 w-72 space-y-1 text-left font-mono text-[11.5px]">
                  {BOOT.slice(0, bootStep).map((l, i) => (
                    <p key={l} className={cx("flex items-center gap-2", i === BOOT.length - 1 ? "text-emerald-600" : "text-slate-500")}><span className="text-blue-500">▸</span>{l}<span className="ml-auto text-emerald-600">OK</span></p>
                  ))}
                  {bootStep >= BOOT.length && ai.data && (
                    <p className={cx("flex items-center gap-2", ai.data.state === "ready" ? "text-emerald-600" : "text-amber-700")}><span className="text-blue-500">▸</span>{ai.data.state === "ready" ? `AI: ${ai.data.providerLabel}` : "AI: not on (rule-based helper)"}<span className="ml-auto">{ai.data.state === "ready" ? "OK" : "OFF"}</span></p>
                  )}
                </div>
              ) : <Button variant="dark" size="lg" className="mt-6" icon={<Power className="size-4" />} onClick={wake}>{`Wake ${ASSISTANT}`}</Button>}
            </div>
          </div>
        )}
      </section>

      {/* Briefing panel */}
      <aside className="page-in flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5">
        <div className={cx("p-4", SURFACE)}>
          <p className="text-[13px] font-semibold">Today</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{d ? `${d.overview} ${d.todo}` : "Loading…"}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(d?.stats || []).map((s, i) => {
              const Icon = STAT_ICONS[i % STAT_ICONS.length]!;
              const tone = STAT_TONES[i % STAT_TONES.length]!;
              return (
                <div key={s.label} className={cx("relative overflow-hidden rounded-[10px] border border-line/80 bg-gradient-to-br to-white p-2.5", GRADIENTS[tone].wash)} title={s.sub}>
                  <span className={cx("pointer-events-none absolute -right-5 -top-6 size-14 rounded-full blur-xl", GRADIENTS[tone].blob)} />
                  <span className={cx("relative grid size-6 place-items-center rounded-[8px] bg-gradient-to-br text-white shadow-sm", GRADIENTS[tone].icon)}><Icon className="size-3.5" /></span>
                  <p className={cx("text-grad relative mt-1.5 bg-gradient-to-r text-[22px] font-light leading-none tabular-nums", GRADIENTS[tone].text)}>{s.value}</p>
                  <p className="relative mt-1 truncate text-[10.5px] text-muted">{s.label}</p>
                </div>
              );
            })}
          </div>
        </div>

        {d && d.priorities.length > 0 && (
          <div className={cx("p-4", SURFACE)}>
            <p className="mb-2 text-[13px] font-semibold">Needs your attention</p>
            <div className="space-y-1">
              {d.priorities.map((p, i) => (
                <Link key={i} href={p.href || "#"} className="flex items-center gap-2.5 rounded-[10px] px-2 py-2 transition hover:bg-slate-50">
                  <span className={cx("size-2 shrink-0 rounded-full", p.tone === "warn" ? "bg-amber-400" : p.tone === "ok" ? "bg-emerald-500" : "bg-blue-500")} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[12.5px] font-medium">{p.title}</span><span className="block truncate text-[11px] text-muted">{p.lines[0]}</span></span>
                  <ChevronRight className="size-4 shrink-0 text-muted" />
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className={cx("p-4", SURFACE)}>
          <p className="mb-2 text-[13px] font-semibold">Systems</p>
          <ul className="space-y-1.5">
            {(d?.systems || []).map((s) => (
              <li key={s.key} className="flex items-center gap-2 text-[12.5px]">
                {s.ok ? <Check className="size-3.5 text-emerald-600" /> : <AlertTriangle className="size-3.5 text-amber-500" />}
                <span>{s.label}</span><span className="ml-auto truncate text-[11px] text-muted">{s.ok ? s.on : s.off}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className={cx("p-2", SURFACE)}>
          <p className="px-2 pb-1 pt-2 text-[13px] font-semibold">How I work</p>
          {STEPS.map(([title, text, href], i) => (
            <div key={title}>
              <button onClick={() => setFaq(faq === i ? null : i)} className="flex w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left text-[12.5px] hover:bg-slate-50">
                <span className="text-[11px] text-muted">0{i + 1}</span>{title}<ChevronDown className={cx("ml-auto size-3.5 text-muted transition", faq === i && "rotate-180")} />
              </button>
              {faq === i && <p className="px-2 pb-2 pl-7 text-[12px] leading-relaxed text-muted">{text} <Link href={href} className="font-medium text-blue-700 hover:underline">Open</Link></p>}
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
