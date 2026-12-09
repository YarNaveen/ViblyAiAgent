"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, ChevronDown, MessageSquarePlus, Mic, MicOff, Send, Square, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { RobotHead } from "robot-heads";
import { cx } from "@/components/ui";

/* ------------------------------ Shared types ------------------------------ */

export type Card = { title: string; lines: string[]; href?: string; tone?: "ok" | "warn" | "info" };
export type Action = { label: string; href?: string; say?: string };
export type Reply = { reply: string; speak: string; cards?: Card[]; actions?: Action[] };
/** One tool step the agent took, shown live under its reply. */
export type Step = { id: string; label: string; state: "running" | "done" | "error" | "needs_approval"; detail?: string };
/** engine: "ai" = a real model answered; "rules" = the rule-based helper (AI not on). */
export type Msg = { role: "user" | "assistant"; text: string; cards?: Card[]; actions?: Action[]; engine?: "ai" | "rules"; steps?: Step[]; notice?: string; notices?: string[]; runId?: string; status?: string };
export type AiInfo = { state: "ready" | "not_configured" | "no_budget" | "budget_used"; message: string; providerLabel: string; model: string; budgetUsd: number; spentUsd: number };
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
/** The day (local, YYYY-MM-DD) the assistant was last woken: the wake-up screen shows once a day. */
const awakeDayStore = store<string>("vibly.awakeDay", "", ls);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const awakeStore = {
  use: () => awakeDayStore.use() === today(),
  set: (v: boolean) => awakeDayStore.set(v ? today() : ""),
  get: () => awakeDayStore.get() === today(),
};
/** Whether the floating assistant panel is open (the sidebar's "Ask Vibly" opens it on desktop). */
export const dockStore = store<boolean>("vibly.dock", false, ss);
/** The current conversation (the server keeps its history, so the agent remembers earlier turns). Kept across visits. */
export const convStore = store<string>("vibly.conversation", "", ls);

/** Is real AI on? Shared by the sidebar, the assistant header and Settings. */
export function useAiStatus() {
  return useApi<AiInfo>("/api/ai/status");
}
/** Short honest label: "AI on" only when a real model will answer. */
export const aiLabel = (s?: AiInfo | null) =>
  !s ? "" : s.state === "ready" ? `AI on · ${s.providerLabel.replace(/ \(.*\)$/, "")}` : s.state === "not_configured" ? "AI not connected · rule-based helper" : s.state === "no_budget" ? "AI off · budget $0 · rule-based helper" : "AI paused · budget used · rule-based helper";

/** Reads a server-sent-events response; falls back to plain JSON (e.g. the static web preview). */
async function streamChat(path: string, body: unknown, onEvent: (e: Record<string, unknown>) => void, signal?: AbortSignal) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (res.status === 401 && !location.pathname.startsWith("/login")) location.href = "/login";
  const type = res.headers.get("content-type") || "";
  if (!type.includes("text/event-stream")) {
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
    onEvent({ type: "done", ...json });
    return;
  }
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (line) onEvent(JSON.parse(line.slice(6)));
    }
  }
}

/** The assistant's display name (set NEXT_PUBLIC_ASSISTANT_NAME to change it). */
export const ASSISTANT = process.env.NEXT_PUBLIC_ASSISTANT_NAME || "FRIDAY";

/** Models sometimes answer in markdown; show and speak it as plain text. */
export function plain(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*/g, ""))
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, "$1$2")
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/^\s*[*\-•]\s+/gm, "• ");
}

/* ---------------------------------- Voice --------------------------------- */

type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function pickVoice() {
  const voices = window.speechSynthesis.getVoices();
  // Indian English first.
  const prefs = [/Neerja/i, /Google .*India|en-IN/i, /Heera|Ravi|Prabhat/i, /Google UK English Female/i, /Microsoft (Libby|Sonia|Aria|Jenny)/i, /en-GB/i, /en-US/i, /^en/i];
  for (const p of prefs) {
    const v = voices.find((x) => p.test(x.name) || p.test(x.lang));
    if (v) return v;
  }
  return voices[0];
}

/**
 * Voice: replies are spoken with the browser's speech engine (Indian English when available; the
 * mute toggle is remembered). Speech in is recorded and transcribed on our server by Groq Whisper
 * when configured, otherwise by the browser's own recogniser.
 */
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
    const parts = plain(text).replace(/\s+/g, " ").match(/[^.!?]+[.!?]*/g) || [text];
    const voice = pickVoice();
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.trim());
      if (voice) u.voice = voice;
      u.lang = voice?.lang || "en-IN";
      u.rate = 1.02;
      u.pitch = 1.05;
      if (i === 0) u.onstart = () => setState("speaking");
      if (i === parts.length - 1) { u.onend = () => setState("idle"); u.onerror = () => setState("idle"); }
      synth.speak(u);
    });
  }, []);

  // Server speech-to-text (Groq Whisper) when configured; otherwise the browser's recogniser.
  const [stt, setStt] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/voice/transcribe").then((r) => (r.ok ? r.json() : null)).then((j) => { if (alive) setStt(Boolean(j?.available)); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const media = useRef<{ rec: MediaRecorder; stream: MediaStream; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [voiceError, setVoiceError] = useState("");
  const canRecord = typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  const supportsListening = (stt && canRecord) || (typeof window !== "undefined" && Boolean((window as unknown as { webkitSpeechRecognition?: unknown; SpeechRecognition?: unknown }).webkitSpeechRecognition || (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition));

  const record = useCallback(async () => {
    if (media.current) { media.current.rec.stop(); return; } // second press = done talking
    setVoiceError("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setVoiceError("Microphone access was blocked. Allow it in the browser, or type instead.");
      return;
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      clearTimeout(media.current?.timer);
      stream.getTracks().forEach((t) => t.stop());
      media.current = null;
      const blob = new Blob(chunks, { type: rec.mimeType || type || "audio/webm" });
      if (blob.size < 1200) { setState("idle"); return; } // too short to be speech
      setState("thinking");
      try {
        const fd = new FormData();
        fd.append("audio", blob, `speech.${/ogg/.test(blob.type) ? "ogg" : /mp4/.test(blob.type) ? "m4a" : "webm"}`);
        const r = await fetch("/api/voice/transcribe", { method: "POST", body: fd });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Transcription failed");
        setState("idle");
        if (j.text) heard.current?.(String(j.text));
        else setVoiceError("I didn't catch that. Please try again.");
      } catch (e) {
        setState("idle");
        setVoiceError(e instanceof Error ? e.message : "Transcription failed");
      }
    };
    // Hard stop after 45 seconds.
    media.current = { rec, stream, timer: setTimeout(() => { if (rec.state === "recording") rec.stop(); }, 45_000) };
    rec.start();
    setState("listening");
  }, []);

  const listen = useCallback(() => {
    window.speechSynthesis?.cancel();
    if (stt && canRecord) { void record(); return; }
    const W = window as unknown as { webkitSpeechRecognition?: new () => Recognition; SpeechRecognition?: new () => Recognition };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor) return;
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
  }, [stt, canRecord, record]);

  return { state, setState, speak, stop, listen, supportsListening, engine: stt && canRecord ? "whisper" : "browser", voiceError, muted, setMuted: (m: boolean) => { mutedStore.set(m); if (m) stop(); } };
}

/* ------------------------------- Robot head ------------------------------- */

/** The assistant's face: the cobalt TV-headed robot (robot-heads), whose LED face and motion follow its state. */
export function Orb({ state = "idle", size = 220, className }: { state?: OrbState; size?: number; className?: string }) {
  return (
    <RobotHead shape="rectangle" state={state} size={size} color="#2b49a3" trimColor="#93a6c8" screenColor="#e8f2ff"
      antenna={size >= 64} floorShadow={size >= 64} className={className} aria-label={`${ASSISTANT}, ${state}`} />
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
export function AssistantChat({ initial = [], suggestions = [], onState, className, autoFocus, onSaved }: { initial?: Msg[]; suggestions?: string[]; onState?: (s: OrbState) => void; className?: string; autoFocus?: boolean; onSaved?: () => void }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [loadingHistory, setLoadingHistory] = useState(() => Boolean(convStore.get()));
  // Show the earlier messages of the current chat (the server keeps them).
  useEffect(() => {
    const id = convStore.get();
    if (!id) return;
    let live = true;
    api<{ turns: { role: "user" | "assistant"; content: string; engine: string }[] }>(`/api/assistant/conversations/${id}`)
      .then((r) => { if (live && r.turns.length) setMsgs((m) => [...m.slice(0, initial.length), ...r.turns.map((t): Msg => ({ role: t.role, text: t.content, engine: t.role === "assistant" ? (t.engine === "rules" ? "rules" : "ai") : undefined }))]); })
      .catch(() => {})
      .finally(() => { if (live) setLoadingHistory(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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

  const [runId, setRunId] = useState<string | null>(null);
  // Update the reply being streamed (always the last message).
  const patchLast = (f: (m: Msg) => Msg) => setMsgs((list) => (list.length && list[list.length - 1].role === "assistant" ? [...list.slice(0, -1), f(list[list.length - 1])] : list));

  const send = useCallback(async (raw: string) => {
    const t = raw.trim();
    if (!t || busy) return;
    voice.stop();
    setMsgs((m) => [...m, { role: "user", text: t }, { role: "assistant", text: "", steps: [] }]);
    setText("");
    setBusy(true);
    let final: Record<string, unknown> | null = null;
    try {
      await streamChat("/api/assistant/chat", { text: t, conversationId: convStore.get() || undefined }, (e) => {
        if (e.type === "conversation") convStore.set(String(e.conversationId));
        else if (e.type === "run") setRunId(String(e.runId));
        else if (e.type === "notice") patchLast((m) => ({ ...m, notices: [...(m.notices || []), String(e.message)] }));
        else if (e.type === "text") patchLast((m) => ({ ...m, engine: "ai", text: m.text + String(e.delta) }));
        else if (e.type === "tool") {
          const s = e as unknown as Step & { id: string };
          patchLast((m) => ({ ...m, engine: "ai", steps: [...(m.steps || []).filter((x) => x.id !== s.id), { id: s.id, label: s.label, state: s.state, detail: s.detail }] }));
        } else if (e.type === "error") patchLast((m) => ({ ...m, engine: "ai", text: `${m.text}${m.text ? "\n\n" : ""}${String(e.message)}`, status: "failed" }));
        else if (e.type === "done") final = e;
      });
      const r = final as (Reply & { engine?: "ai" | "rules"; notice?: string; runId?: string; status?: string }) | null;
      if (r) {
        patchLast((m) => ({ ...m, text: r.reply || m.text, cards: r.cards, actions: r.actions, engine: r.engine, notice: r.notice, runId: r.runId, status: r.status }));
        voice.speak(r.speak || r.reply);
        setMood(r.status === "failed" ? "error" : "happy");
      } else setMood("error");
      setTimeout(() => setMood(null), 1800);
    } catch (e) {
      patchLast((m) => ({ ...m, text: e instanceof Error ? e.message : "Something went wrong.", status: "failed" }));
      setMood("error");
      setTimeout(() => setMood(null), 2500);
    } finally {
      setBusy(false);
      setRunId(null);
      onSaved?.();
    }
  }, [busy, voice, onSaved]);

  const stop = async () => {
    if (!runId) return;
    await api(`/api/agent/runs/${runId}`, { body: { action: "cancel" } }).catch(() => null);
  };
  useEffect(() => { sendRef.current = (t) => void send(t); }, [send]);

  const act = (a: Action) => (a.href ? router.push(a.href) : a.say ? void send(a.say) : undefined);

  return (
    <div className={cx("flex min-h-0 flex-col", className)}>
      <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
        {loadingHistory && <p className="text-center text-[12px] text-muted">Loading this chat…</p>}
        {msgs.map((m, i) => (
          <div key={i} className={cx("max-w-[92%]", m.role === "user" ? "ml-auto" : "")}>
            <div className={cx("rounded-[10px] px-4 py-2.5 text-[14px] leading-relaxed", m.role === "user" ? "rounded-br-md bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white shadow-md shadow-blue-500/20" : "rounded-bl-md bg-[#f1f5fb] text-ink")}>
              {m.role === "assistant" && (
                <span className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-brand">{ASSISTANT}
                  {m.engine === "rules" && <span className="rounded-md bg-amber-100 px-1.5 py-px text-[10px] font-medium text-amber-800" title={m.notice}>Rule-based · AI not on</span>}
                  {m.engine === "ai" && <span className="rounded-md bg-emerald-100 px-1.5 py-px text-[10px] font-medium text-emerald-800">AI</span>}
                </span>
              )}
              {m.steps && m.steps.length > 0 && (
                <span className="mb-1.5 block space-y-0.5">
                  {m.steps.map((s) => (
                    <span key={s.id} className="flex items-center gap-1.5 text-[12px] text-muted">
                      <span className={cx("size-1.5 rounded-full", s.state === "running" ? "animate-pulse bg-brand" : s.state === "done" ? "bg-emerald-500" : s.state === "needs_approval" ? "bg-amber-500" : "bg-rose-500")} />
                      {s.label}{s.state === "needs_approval" ? ": needs your approval" : s.state === "error" ? `: failed${s.detail ? ` (${s.detail})` : ""}` : ""}
                    </span>
                  ))}
                </span>
              )}
              {m.text ? <span className="whitespace-pre-wrap">{m.role === "assistant" ? plain(m.text) : m.text}</span> : busy && i === msgs.length - 1 ? <span className="flex gap-1 py-1">{[0, 1, 2].map((k) => <span key={k} className="size-1.5 animate-bounce rounded-full bg-brand" style={{ animationDelay: `${k * 120}ms` }} />)}</span> : null}
              {m.notices?.map((n, k) => <span key={k} className="mt-1 block text-[11px] text-amber-700">{n}</span>)}
              {m.status === "cancelled" && <span className="mt-1 block text-[11px] text-muted">Task stopped. Say &quot;continue&quot; to pick it up.</span>}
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
        <div ref={end} />
      </div>
      {suggestions.length > 0 && msgs.length <= 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestions.map((s) => <button key={s} onClick={() => void send(s)} className="rounded-[10px] border border-line bg-panel px-3 py-1.5 text-xs text-muted transition hover:border-blue-300 hover:text-brand">{s}</button>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="mt-3 flex items-center gap-2 rounded-[10px] border border-line bg-panel p-1.5 pl-4 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
        <input autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} placeholder={voice.state === "listening" ? (voice.engine === "whisper" ? "Listening… press the mic again when you're done" : "Listening…") : `Ask or tell ${ASSISTANT} anything`} className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted/60" />
        <button type="button" onClick={() => voice.setMuted(!voice.muted)} className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-panel-2 hover:text-ink" aria-label={voice.muted ? "Unmute voice" : "Mute voice"} title={voice.muted ? "Voice off" : "Voice on"}>
          {voice.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        {voice.supportsListening && (
          <button type="button" onClick={voice.listen} className={cx("grid size-9 place-items-center rounded-[10px] transition", voice.state === "listening" ? "animate-pulse bg-rose-500 text-white" : "text-muted hover:bg-panel-2 hover:text-ink")} aria-label={`Speak to ${ASSISTANT}`} title={voice.engine === "whisper" ? "Speak (Groq Whisper)" : "Speak"}>
            {voice.state === "listening" ? <MicOff className="size-4" /> : <Mic className="size-4" />}
          </button>
        )}
        {busy && runId ? (
          <button type="button" onClick={() => void stop()} className="grid size-9 place-items-center rounded-full bg-rose-500 text-white transition hover:bg-rose-600" aria-label="Stop this task" title="Stop"><Square className="size-3.5 fill-current" /></button>
        ) : (
          <button type="submit" disabled={!text.trim() || busy} className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white transition disabled:opacity-30" aria-label="Send"><Send className="size-4" /></button>
        )}
      </form>
      {voice.voiceError && <p className="mt-1.5 text-[12px] text-rose-600" role="alert">{voice.voiceError}</p>}
    </div>
  );
}

/* ------------------------------- Chat history ------------------------------ */

type ChatSummary = { id: string; title: string; updated: string; turns: number };

/**
 * The person's chats: switch between them, start a new one or delete an old one. `onSwitch` is
 * called after the current chat changed, so the caller can show it.
 */
export function ChatMenu({ onSwitch, refreshKey = 0 }: { onSwitch: () => void; refreshKey?: number }) {
  const [open, setOpen] = useState(false);
  const current = convStore.use();
  const list = useApi<{ conversations: ChatSummary[] }>(`/api/assistant/conversations?r=${refreshKey}`);
  const chats = list.data?.conversations || [];
  const title = chats.find((c) => c.id === current)?.title || "New chat";
  const pick = (id: string) => { convStore.set(id); setOpen(false); onSwitch(); };
  const remove = async (id: string) => {
    if (!window.confirm("Delete this chat? Its messages are removed for good. Tasks, approvals and vendors are not affected.")) return;
    await api(`/api/assistant/conversations/${id}`, { method: "DELETE" }).catch(() => null);
    if (id === convStore.get()) pick("");
    void list.reload();
  };
  return (
    <div className="relative flex items-center gap-1.5">
      <button onClick={() => { setOpen((o) => !o); if (!open) void list.reload(); }} className="flex max-w-[220px] items-center gap-1.5 rounded-[10px] border border-line bg-white px-2.5 py-1.5 text-[12px] text-ink hover:border-blue-300" title="Your chats">
        <span className="truncate">{title}</span><ChevronDown className="size-3.5 shrink-0 text-muted" />
      </button>
      <button onClick={() => pick("")} className="flex items-center gap-1 rounded-[10px] border border-line bg-white px-2.5 py-1.5 text-[12px] text-ink hover:border-blue-300" title="Start a new chat">
        <MessageSquarePlus className="size-3.5" />New chat
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-40 max-h-[360px] w-[300px] overflow-y-auto rounded-[10px] border border-line bg-white p-1.5 shadow-xl">
          {chats.length === 0 && <p className="px-2 py-3 text-[12px] text-muted">No saved chats yet.</p>}
          {chats.map((c) => (
            <div key={c.id} className={cx("group flex items-center gap-1 rounded-[8px] px-2 py-1.5 hover:bg-slate-50", c.id === current && "bg-blue-50")}>
              <button onClick={() => pick(c.id)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[12.5px] text-ink">{c.title}</span>
                <span className="block text-[10.5px] text-muted">{timeAgo(c.updated)} · {c.turns} messages</span>
              </button>
              <button onClick={() => void remove(c.id)} className="grid size-7 place-items-center rounded-[8px] text-muted opacity-60 hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100" aria-label="Delete chat" title="Delete chat"><Trash2 className="size-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------- Dock ---------------------------------- */

const PAGE_TOPIC: Record<string, string> = { "/discovery": "Explain discovery", "/leads": "Explain vendors", "/demos": "Explain the demo page" };

/** Floating assistant available on every page except Home. */
export function AssistantDock() {
  const path = usePathname();
  const open = dockStore.use();
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => dockStore.set(typeof v === "function" ? v(dockStore.get()) : v);
  const [orb, setOrb] = useState<OrbState>("idle");
  const ai = useAiStatus();
  if (path.startsWith("/home") || path.startsWith("/overview")) return null;
  const explain = PAGE_TOPIC[Object.keys(PAGE_TOPIC).find((p) => path.startsWith(p)) || ""];
  return (
    <>
      {open && (
        <div className="fixed bottom-24 right-5 z-50 flex h-[min(620px,calc(100vh-140px))] lg:bottom-5 w-[min(420px,calc(100vw-40px))] flex-col rounded-[10px] border border-white/80 bg-white/95 p-4 text-ink shadow-2xl shadow-blue-900/25 backdrop-blur">
          <div className="mb-3 flex items-center gap-3">
            <Orb state={orb} size={44} />
            <div className="flex-1">
              <p className="text-sm font-bold">{ASSISTANT}</p>
              <p className="text-xs text-muted" title={ai.data?.message}>{aiLabel(ai.data) || "Outreach assistant"}</p>
            </div>
            <button onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-[10px] text-muted hover:bg-panel-2 hover:text-ink" aria-label="Close assistant"><X className="size-4" /></button>
          </div>
          <AssistantChat className="flex-1" autoFocus onState={setOrb}
            initial={[{ role: "assistant", text: "How can I help? I can explain this page, give you a status report or run a task for you." }]}
            suggestions={[explain, "Give me a status report", "What needs my attention?", "Research the top 5"].filter(Boolean) as string[]} />
        </div>
      )}
      <button onClick={() => setOpen((o) => !o)} className="fixed bottom-5 right-5 z-50 grid size-16 lg:hidden place-items-center rounded-full bg-white shadow-xl shadow-brand/25 ring-1 ring-brand/20 transition hover:scale-105" aria-label={`Open ${ASSISTANT} assistant`}>
        <Orb state={open ? orb : "idle"} size={56} />
      </button>
    </>
  );
}
