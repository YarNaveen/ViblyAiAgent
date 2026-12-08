"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Mic, MicOff, Send, Volume2, VolumeX, X } from "lucide-react";
import { api } from "@/lib/client";
import { RobotHead } from "robot-heads";
import { cx } from "@/components/ui";

/* ------------------------------ Shared types ------------------------------ */

export type Card = { title: string; lines: string[]; href?: string; tone?: "ok" | "warn" | "info" };
export type Action = { label: string; href?: string; say?: string };
export type Reply = { reply: string; speak: string; cards?: Card[]; actions?: Action[] };
export type Msg = { role: "user" | "assistant"; text: string; cards?: Card[]; actions?: Action[] };
export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "searching" | "working" | "happy" | "error" | "sleeping";

/* ------------------------------ Small stores ------------------------------ */
// Tiny external stores so preferences survive navigation without effects or hydration mismatches.

function store<T>(key: string, fallback: T, storage: () => Storage | null) {
  const subs = new Set<() => void>();
  let cache: { raw: string | null; val: T } | null = null;
  const read = (): T => {
    const s = storage();
    const raw = s ? s.getItem(key) : null;
    if (!cache || cache.raw !== raw) cache = { raw, val: raw == null ? fallback : (JSON.parse(raw) as T) };
    return cache.val;
  };
  return {
    use: () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, read, () => fallback),
    set: (v: T) => { storage()?.setItem(key, JSON.stringify(v)); subs.forEach((f) => f()); },
    get: read,
  };
}
const ls = () => (typeof window === "undefined" ? null : window.localStorage);
const ss = () => (typeof window === "undefined" ? null : window.sessionStorage);
export const mutedStore = store<boolean>("vibly.muted", false, ls);
export const awakeStore = store<boolean>("vibly.awake", false, ss);
/** Whether the floating assistant panel is open (the sidebar's "Ask Vibly" opens it on desktop). */
export const dockStore = store<boolean>("vibly.dock", false, ss);

/* ---------------------------------- Voice --------------------------------- */

type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function pickVoice() {
  const voices = window.speechSynthesis.getVoices();
  const prefs = [/Google UK English Female/i, /Microsoft (Libby|Sonia|Aria|Jenny|Neerja)/i, /Zira/i, /Samantha/i, /en-IN/i, /en-GB/i, /en-US/i, /^en/i];
  for (const p of prefs) {
    const v = voices.find((x) => p.test(x.name) || p.test(x.lang));
    if (v) return v;
  }
  return voices[0];
}

/** Text-to-speech and speech-to-text using the browser's built-in engines (nothing leaves the browser except via the browser's own service). */
export function useVoice(onHeard?: (text: string) => void) {
  const muted = mutedStore.use();
  const [state, setState] = useState<OrbState>("idle");
  const rec = useRef<Recognition | null>(null);
  const heard = useRef(onHeard);
  useEffect(() => { heard.current = onHeard; }, [onHeard]);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setState("idle");
  }, []);

  const speak = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || mutedStore.get() || !text) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    // Chrome cuts off long utterances, so speak sentence by sentence.
    const parts = text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]*/g) || [text];
    const voice = pickVoice();
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.trim());
      if (voice) u.voice = voice;
      u.rate = 1.02;
      u.pitch = 1.05;
      if (i === 0) u.onstart = () => setState("speaking");
      if (i === parts.length - 1) { u.onend = () => setState("idle"); u.onerror = () => setState("idle"); }
      synth.speak(u);
    });
  }, []);

  const supportsListening = typeof window !== "undefined" && Boolean((window as unknown as { webkitSpeechRecognition?: unknown; SpeechRecognition?: unknown }).webkitSpeechRecognition || (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition);

  const listen = useCallback(() => {
    const W = window as unknown as { webkitSpeechRecognition?: new () => Recognition; SpeechRecognition?: new () => Recognition };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return;
    window.speechSynthesis?.cancel();
    if (rec.current) { rec.current.stop(); return; }
    const r = new Ctor();
    r.lang = "en-IN";
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const text = Array.from(e.results).map((x) => x[0].transcript).join(" ").trim();
      if (text) heard.current?.(text);
    };
    r.onend = () => { rec.current = null; setState((s) => (s === "listening" ? "idle" : s)); };
    r.onerror = () => { rec.current = null; setState("idle"); };
    rec.current = r;
    setState("listening");
    r.start();
  }, []);

  return { state, setState, speak, stop, listen, supportsListening, muted, setMuted: (m: boolean) => { mutedStore.set(m); if (m) stop(); } };
}

/* ------------------------------- Robot head ------------------------------- */

/** The assistant's face: the cobalt TV-headed robot (robot-heads), whose LED face and motion follow its state. */
export function Orb({ state = "idle", size = 220, className }: { state?: OrbState; size?: number; className?: string }) {
  return (
    <RobotHead shape="rectangle" state={state} size={size} color="#2b49a3" trimColor="#93a6c8" screenColor="#e8f2ff"
      antenna={size >= 64} floorShadow={size >= 64} className={className} aria-label={`Vibly, ${state}`} />
  );
}

/* ------------------------------ Typewriter text --------------------------- */

export function Typewriter({ text, speed = 18, className, onDone }: { text: string; speed?: number; className?: string; onDone?: () => void }) {
  const [shown, setShown] = useState({ text, n: 0 });
  const n = shown.text === text ? shown.n : 0;
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);
  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      i += 2;
      setShown({ text, n: i });
      if (i >= text.length) { clearInterval(t); done.current?.(); }
    }, speed);
    return () => clearInterval(t);
  }, [text, speed]);
  return <span className={className}>{text.slice(0, n)}{n < text.length && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-current" />}</span>;
}

/* ---------------------------------- Chat ---------------------------------- */

const TONE = { ok: "border-emerald-200 bg-emerald-50", warn: "border-amber-200 bg-amber-50", info: "border-brand/20 bg-brand-soft/60" };

/** Conversation console: text or voice in, spoken + written replies with cards and quick actions. */
export function AssistantChat({ initial = [], suggestions = [], onState, className, autoFocus }: { initial?: Msg[]; suggestions?: string[]; onState?: (s: OrbState) => void; className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const sendRef = useRef<(t: string) => void>(() => {});
  const voice = useVoice((heard) => sendRef.current(heard));
  const [mood, setMood] = useState<OrbState | null>(null);
  const orb: OrbState = busy ? "thinking" : voice.state !== "idle" ? voice.state : mood || "idle";
  useEffect(() => { onState?.(orb); }, [orb, onState]);
  // Scroll only the message list, never the page around it.
  useEffect(() => { const box = end.current?.parentElement; if (box) box.scrollTo({ top: box.scrollHeight, behavior: "smooth" }); }, [msgs, busy]);

  const send = useCallback(async (raw: string) => {
    const t = raw.trim();
    if (!t || busy) return;
    voice.stop();
    const history = msgs.slice(-6).map((m) => ({ role: m.role, content: m.text }));
    setMsgs((m) => [...m, { role: "user", text: t }]);
    setText("");
    setBusy(true);
    try {
      const r = await api<Reply>("/api/assistant/chat", { body: { text: t, history } });
      setMsgs((m) => [...m, { role: "assistant", text: r.reply, cards: r.cards, actions: r.actions }]);
      voice.speak(r.speak);
      setMood("happy");
      setTimeout(() => setMood(null), 1800);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", text: e instanceof Error ? e.message : "Something went wrong." }]);
      setMood("error");
      setTimeout(() => setMood(null), 2500);
    } finally {
      setBusy(false);
    }
  }, [busy, msgs, voice]);
  useEffect(() => { sendRef.current = (t) => void send(t); }, [send]);

  const act = (a: Action) => (a.href ? router.push(a.href) : a.say ? void send(a.say) : undefined);

  return (
    <div className={cx("flex min-h-0 flex-col", className)}>
      <div className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        {msgs.map((m, i) => (
          <div key={i} className={cx("max-w-[92%]", m.role === "user" ? "ml-auto" : "")}>
            <div className={cx("rounded-[10px] px-4 py-2.5 text-[14px] leading-relaxed", m.role === "user" ? "rounded-br-md bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white shadow-md shadow-blue-500/20" : "rounded-bl-md bg-[#f1f5fb] text-ink")}>
              {m.role === "assistant" && <span className="mb-0.5 block text-[11px] font-semibold text-brand">Vibly</span>}
              {m.text}
            </div>
            {m.cards && m.cards.length > 0 && (
              <div className="mt-2 grid gap-2">
                {m.cards.map((c, j) => (
                  <button key={j} onClick={() => c.href && router.push(c.href)} className={cx("rounded-[10px] border px-3 py-2 text-left text-[13px] text-ink transition hover:shadow-sm", TONE[c.tone || "info"])}>
                    <span className="flex items-center gap-1 font-semibold">{c.title}{c.href && <ArrowUpRight className="size-3.5 opacity-60" />}</span>
                    {c.lines.map((l, k) => <span key={k} className="block text-muted">{l}</span>)}
                  </button>
                ))}
              </div>
            )}
            {m.actions && m.actions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.actions.map((a, j) => <button key={j} onClick={() => act(a)} className="rounded-[10px] border border-blue-200 px-3 py-1 text-xs font-medium text-brand transition hover:bg-brand-soft">{a.label}{a.href ? " →" : ""}</button>)}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="flex gap-1 px-2 py-3">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-brand" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
        <div ref={end} />
      </div>
      {suggestions.length > 0 && msgs.length <= 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestions.map((s) => <button key={s} onClick={() => void send(s)} className="rounded-[10px] border border-line bg-panel px-3 py-1.5 text-xs text-muted transition hover:border-blue-300 hover:text-brand">{s}</button>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="mt-3 flex items-center gap-2 rounded-[10px] border border-line bg-panel p-1.5 pl-4 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
        <input autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} placeholder={voice.state === "listening" ? "Listening…" : "Ask or tell Vibly anything"} className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted/60" />
        <button type="button" onClick={() => voice.setMuted(!voice.muted)} className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-panel-2 hover:text-ink" aria-label={voice.muted ? "Unmute voice" : "Mute voice"} title={voice.muted ? "Voice off" : "Voice on"}>
          {voice.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        {voice.supportsListening && (
          <button type="button" onClick={voice.listen} className={cx("grid size-9 place-items-center rounded-[10px] transition", voice.state === "listening" ? "animate-pulse bg-rose-500 text-white" : "text-muted hover:bg-panel-2 hover:text-ink")} aria-label="Speak to Vibly" title="Speak">
            {voice.state === "listening" ? <MicOff className="size-4" /> : <Mic className="size-4" />}
          </button>
        )}
        <button type="submit" disabled={!text.trim() || busy} className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white transition disabled:opacity-30" aria-label="Send"><Send className="size-4" /></button>
      </form>
    </div>
  );
}

/* ---------------------------------- Dock ---------------------------------- */

const PAGE_TOPIC: Record<string, string> = { "/discovery": "Explain discovery", "/leads": "Explain vendors", "/demos": "Explain demo videos" };

/** Floating assistant available on every page except Home. */
export function AssistantDock() {
  const path = usePathname();
  const open = dockStore.use();
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => dockStore.set(typeof v === "function" ? v(dockStore.get()) : v);
  const [orb, setOrb] = useState<OrbState>("idle");
  if (path.startsWith("/home") || path.startsWith("/overview")) return null;
  const explain = PAGE_TOPIC[Object.keys(PAGE_TOPIC).find((p) => path.startsWith(p)) || ""];
  return (
    <>
      {open && (
        <div className="fixed bottom-24 right-5 z-50 flex h-[min(620px,calc(100vh-140px))] lg:bottom-5 w-[min(420px,calc(100vw-40px))] flex-col rounded-[10px] border border-white/80 bg-white/95 p-4 text-ink shadow-2xl shadow-blue-900/25 backdrop-blur">
          <div className="mb-3 flex items-center gap-3">
            <Orb state={orb} size={44} />
            <div className="flex-1">
              <p className="text-sm font-bold">Vibly</p>
              <p className="text-xs text-muted">Your AI outreach agent</p>
            </div>
            <button onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-[10px] text-muted hover:bg-panel-2 hover:text-ink" aria-label="Close assistant"><X className="size-4" /></button>
          </div>
          <AssistantChat className="flex-1" autoFocus onState={setOrb}
            initial={[{ role: "assistant", text: "How can I help? I can explain this page, give you a status report or run a task for you." }]}
            suggestions={[explain, "Give me a status report", "What needs my attention?", "Research the top 5"].filter(Boolean) as string[]} />
        </div>
      )}
      <button onClick={() => setOpen((o) => !o)} className="fixed bottom-5 right-5 z-50 grid size-16 lg:hidden place-items-center rounded-full bg-white shadow-xl shadow-brand/25 ring-1 ring-brand/20 transition hover:scale-105" aria-label="Open Vibly assistant">
        <Orb state={open ? orb : "idle"} size={56} />
      </button>
    </>
  );
}
