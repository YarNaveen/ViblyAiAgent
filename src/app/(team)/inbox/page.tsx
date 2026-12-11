"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCheck, ExternalLink, Inbox as InboxIcon, Mail, MessageCircle, RefreshCw, Send, Sparkles } from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { Button, PageHeader, SURFACE, Textarea, cx, useToast } from "@/components/ui";

type Conv = {
  id: string; name: string; category: string; area: string; status: string;
  last: { direction: string; channel: string; body: string; at: string };
  unread: number; waiting: boolean; aiDraft: boolean; via: string[];
};
type InboxData = { conversations: Conv[]; counts: Record<string, number>; connected: { email: boolean; whatsapp: boolean } };
type Msg = {
  id: string; direction: "out" | "in"; channel: string; subject: string; body: string; status: string; author: string; kind: string;
  external_id: string | null; created_at: string; sent_at: string | null; needs_human: number;
  open_count?: number; opened_at?: string | null; click_count?: number;
};
type Detail = {
  lead: { id: string; name: string; category: string; area: string; email: string; phone: string; whatsapp: string; status: string };
  messages: Msg[];
  links: { whatsapp: string; waTo: string };
  whatsapp: { api: boolean; window: boolean };
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "waiting", label: "Waiting for you" },
  { id: "email", label: "Email" },
  { id: "whatsapp", label: "WhatsApp" },
];

/** WhatsApp green / email blue: the same colours everywhere so the channel is clear at a glance. */
function ChannelTag({ channel, light }: { channel: string; light?: boolean }) {
  const wa = channel === "whatsapp";
  return (
    <span className={cx("inline-flex items-center gap-1 text-[11px] font-medium", light ? "text-white/80" : wa ? "text-emerald-700" : "text-sky-700")}>
      {wa ? <MessageCircle className="size-3" /> : <Mail className="size-3" />}{wa ? "WhatsApp" : "Email"}
    </span>
  );
}

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** One place for every reply from businesses, by email and WhatsApp, and for answering them. */
export default function InboxPage() {
  const toast = useToast();
  const [f, setF] = useState("all");
  const list = useApi<InboxData>(`/api/inbox?f=${f}`);
  const [open, setOpen] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const { reload } = list;

  // New replies arrive in the background: refresh the list every 30 seconds while the page is open.
  useEffect(() => {
    const t = setInterval(() => void reload(), 30_000);
    return () => clearInterval(t);
  }, [reload]);

  const check = async () => {
    setChecking(true);
    try {
      const r = await api<{ ok?: boolean; added?: number; error?: string; skipped?: string }>("/api/outreach/check-inbox", { method: "POST" });
      if (r.error) toast(r.error, "error");
      else toast(r.added ? `${r.added} new repl${r.added === 1 ? "y" : "ies"}` : "No new email replies", "ok");
      await reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not check", "error");
    } finally {
      setChecking(false);
    }
  };

  const convs = list.data?.conversations || [];
  const counts = list.data?.counts || {};
  const conn = list.data?.connected;

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4 lg:p-6">
      <PageHeader icon={<InboxIcon className="size-5" />} title="Inbox" subtitle="Every reply from businesses, by email and WhatsApp, in one place. Read and answer here."
        actions={<Button variant="secondary" icon={<RefreshCw className="size-3.5" />} loading={checking} onClick={() => void check()}>Check for new replies</Button>} />

      {/* Which channels bring replies in by themselves */}
      {conn && (
        <div className="flex flex-wrap gap-2 text-[12.5px]">
          <span className={cx("inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5", conn.email ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800")}>
            <Mail className="size-3.5" />{conn.email ? "Email replies come in automatically" : "Email replies: not connected"}
          </span>
          {conn.whatsapp ? (
            <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800"><MessageCircle className="size-3.5" />WhatsApp replies come in automatically</span>
          ) : (
            <Link href="/settings#whatsapp" className="inline-flex items-center gap-1.5 rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-800 hover:bg-amber-100">
              <MessageCircle className="size-3.5" />WhatsApp replies: not connected yet. <span className="font-medium underline">Connect for free</span>
            </Link>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((x) => (
          <button key={x.id} onClick={() => { setF(x.id); setOpen(null); }}
            className={cx("flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] transition", f === x.id ? "bg-[#0f1b2d] text-white" : "bg-white text-ink/70 hover:bg-slate-100")}>
            {x.label}<span className={cx("text-[11px] tabular-nums", f === x.id ? "text-white/60" : "opacity-60")}>{counts[x.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        {/* Conversations */}
        <div className={cx(SURFACE, "overflow-hidden", open && "hidden lg:block")}>
          {list.loading && !list.data && <p className="p-6 text-center text-sm text-muted">Loading…</p>}
          {list.error && !list.data && <p className="p-6 text-center text-sm text-rose-600">{list.error}</p>}
          {list.data && convs.length === 0 && (
            <div className="p-8 text-center">
              <InboxIcon className="mx-auto size-8 text-muted/60" />
              <p className="mt-2 text-sm font-medium">{f === "all" ? "No replies yet" : "Nothing here"}</p>
              <p className="mt-1 text-[12.5px] text-muted">{f === "all" ? "When a business answers your email or WhatsApp, it shows up here." : "Try another filter."}</p>
            </div>
          )}
          <div className="max-h-[70vh] divide-y divide-line/60 overflow-y-auto">
            {convs.map((c) => (
              <button key={c.id} onClick={() => setOpen(c.id)}
                className={cx("flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50", open === c.id && "bg-sky-50/70")}>
                <span className="relative shrink-0">
                  <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-[12px] font-semibold text-white">{initials(c.name)}</span>
                  <span className={cx("absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full ring-2 ring-white", c.last.channel === "whatsapp" ? "bg-emerald-500" : "bg-sky-500")}>
                    {c.last.channel === "whatsapp" ? <MessageCircle className="size-2.5 text-white" /> : <Mail className="size-2.5 text-white" />}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className={cx("min-w-0 flex-1 truncate text-[13.5px]", c.unread ? "font-semibold" : "font-medium")}>{c.name}</span>
                    <span className={cx("shrink-0 text-[11px]", c.unread ? "font-medium text-sky-700" : "text-muted")}>{timeAgo(c.last.at)}</span>
                  </span>
                  <span className={cx("mt-0.5 block truncate text-[12.5px]", c.unread ? "text-ink" : "text-muted")}>
                    {c.last.direction === "out" ? "You: " : ""}{c.last.body.replace(/\s+/g, " ")}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    {c.unread > 0 && <span className="rounded-full bg-sky-600 px-1.5 text-[10.5px] font-semibold leading-[18px] text-white">{c.unread} new</span>}
                    {c.aiDraft && <span className="inline-flex items-center gap-1 rounded-[10px] bg-violet-50 px-1.5 text-[10.5px] font-medium leading-[18px] text-violet-700"><Sparkles className="size-2.5" />AI reply ready</span>}
                    {c.waiting && !c.aiDraft && <span className="rounded-[10px] bg-amber-50 px-1.5 text-[10.5px] font-medium leading-[18px] text-amber-800">Waiting for you</span>}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Conversation */}
        <div className={cx(!open && "hidden lg:block")}>
          {open ? <Conversation key={open} id={open} onBack={() => setOpen(null)} onChanged={() => void reload()} />
            : <div className={cx(SURFACE, "grid h-full min-h-[300px] place-items-center p-8 text-center text-sm text-muted")}>Pick a conversation to read and reply.</div>}
        </div>
      </div>
    </div>
  );
}

function Conversation({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const toast = useToast();
  const d = useApi<Detail>(`/api/leads/${id}`);
  const end = useRef<HTMLDivElement>(null);
  const data = d.data;
  const thread = data?.messages.filter((m) => m.status === "sent" || m.status === "received") || [];
  const draft = data ? [...data.messages].reverse().find((m) => m.direction === "out" && (m.status === "draft" || m.status === "failed")) : undefined;
  const lastIn = [...thread].reverse().find((m) => m.direction === "in");

  // Opening the conversation marks their replies as read.
  useEffect(() => {
    api(`/api/inbox/${id}`, { method: "POST" }).then(onChanged).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [thread.length]);

  if (!data) return <div className={cx(SURFACE, "grid min-h-[300px] place-items-center text-sm text-muted")}>{d.error || "Loading…"}</div>;
  const l = data.lead;

  return (
    <div className={cx(SURFACE, "flex max-h-[80vh] min-h-[500px] flex-col")}>
      <div className="flex items-center gap-3 border-b border-line/70 px-4 py-3">
        <button onClick={onBack} className="grid size-8 place-items-center rounded-[10px] text-muted hover:bg-slate-100 lg:hidden" aria-label="Back"><ArrowLeft className="size-4" /></button>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-[12px] font-semibold text-white">{initials(l.name)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{l.name}</p>
          <p className="truncate text-[12px] text-muted">{[l.category, l.area, l.email, l.whatsapp || l.phone].filter(Boolean).join(" · ")}</p>
        </div>
        <Link href={`/leads?q=${encodeURIComponent(l.name)}`} className="inline-flex items-center gap-1 text-[12px] text-sky-700 hover:underline">Full details<ExternalLink className="size-3" /></Link>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 px-4 py-4">
        {thread.length === 0 && <p className="text-center text-sm text-muted">No messages yet.</p>}
        {thread.map((m) => <Bubble key={m.id} m={m} />)}
        <div ref={end} />
      </div>

      <Composer key={draft?.id || "new"} detail={data} draft={draft} lastIn={lastIn}
        onSent={() => { void d.reload(); onChanged(); }} toast={toast} />
    </div>
  );
}

function Bubble({ m }: { m: Msg }) {
  const mine = m.direction === "out";
  const when = m.sent_at || m.created_at;
  return (
    <div className={cx("flex", mine ? "justify-end" : "justify-start")}>
      <div className={cx("max-w-[82%] rounded-[14px] px-3.5 py-2.5 text-[13.5px] shadow-sm", mine ? "rounded-br-[4px] bg-blue-600 text-white" : "rounded-bl-[4px] border border-line/70 bg-white")}>
        {m.subject && m.channel === "email" && <p className={cx("mb-1 text-[11.5px] font-semibold", mine ? "text-white/85" : "text-ink/80")}>{m.subject}</p>}
        <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
        <p className={cx("mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]", mine ? "text-white/70" : "text-muted")}>
          <ChannelTag channel={m.channel} light={mine} />
          <span>{mine ? (m.author === "logged" ? "Logged" : "You") : m.author === "logged" ? "Logged by you" : "They wrote"} · {timeAgo(when)}</span>
          {mine && m.channel === "email" && (
            (m.open_count || 0) > 0
              ? <span className="inline-flex items-center gap-0.5"><CheckCheck className="size-3" />Opened{(m.click_count || 0) > 0 ? " · clicked" : ""}</span>
              : <span className="inline-flex items-center gap-0.5"><Check className="size-3" />Not opened yet</span>
          )}
          {mine && m.channel === "whatsapp" && m.external_id === "manual" && <span>sent from your phone</span>}
        </p>
      </div>
    </div>
  );
}

function Composer({ detail, draft, lastIn, onSent, toast }: {
  detail: Detail; draft?: Msg; lastIn?: Msg; onSent: () => void; toast: ReturnType<typeof useToast>;
}) {
  const l = detail.lead;
  const canEmail = Boolean(l.email);
  const canWa = Boolean(detail.links.whatsapp || detail.links.waTo);
  // Answer on the channel they used last; fall back to whatever this business has.
  const first = (lastIn?.channel === "whatsapp" && canWa) || !canEmail ? "whatsapp" : "email";
  const [ch, setCh] = useState<"email" | "whatsapp">(first);
  const [text, setText] = useState(draft?.body || "");
  const [busy, setBusy] = useState(false);
  const [pendingWa, setPendingWa] = useState(false);
  const subject = draft?.subject || (lastIn?.subject ? (/^re:/i.test(lastIn.subject) ? lastIn.subject : `Re: ${lastIn.subject}`) : `Re: ${l.name}`);
  const waDirect = detail.whatsapp.api && detail.whatsapp.window;

  const go = async () => {
    if (!text.trim()) return toast("Write a message first", "error");
    setBusy(true);
    try {
      if (ch === "email") {
        const r = await api<{ note?: string }>(`/api/leads/${l.id}`, { body: { action: "send_email", subject, body: text } });
        toast(r.note || "Sent", "ok");
        setText("");
        onSent();
      } else if (waDirect) {
        const r = await api<{ note?: string }>(`/api/leads/${l.id}`, { body: { action: "send_whatsapp", body: text } });
        toast(r.note || "Sent", "ok");
        setText("");
        onSent();
      } else {
        // Free click-to-chat: WhatsApp opens with the message typed in; you press Send there.
        const to = detail.links.waTo;
        window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
        setPendingWa(true);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not send", "error");
    } finally {
      setBusy(false);
    }
  };
  const markWaSent = async () => {
    setBusy(true);
    try {
      await api(`/api/leads/${l.id}`, { body: { action: "whatsapp_sent", body: text } });
      toast("Saved in the conversation", "ok");
      setPendingWa(false);
      setText("");
      onSent();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-line/70 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-muted">Reply by</span>
        {(["email", "whatsapp"] as const).map((c) => {
          const ok = c === "email" ? canEmail : canWa;
          return (
            <button key={c} disabled={!ok} onClick={() => { setCh(c); setPendingWa(false); }} title={ok ? "" : c === "email" ? "No email address for this business" : "No WhatsApp number for this business"}
              className={cx("inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] transition disabled:opacity-40",
                ch === c ? (c === "whatsapp" ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-sky-500 bg-sky-50 text-sky-800") : "border-line bg-white text-ink/70 hover:bg-slate-50")}>
              {c === "whatsapp" ? <MessageCircle className="size-3.5" /> : <Mail className="size-3.5" />}{c === "whatsapp" ? "WhatsApp" : "Email"}
            </button>
          );
        })}
        {draft && text === draft.body && <span className="inline-flex items-center gap-1 rounded-[10px] bg-violet-50 px-2 py-0.5 text-[11.5px] font-medium text-violet-700"><Sparkles className="size-3" />AI wrote this reply. Check it, then send.</span>}
      </div>
      <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={ch === "email" ? "Write your email reply…" : "Write your WhatsApp reply…"} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {pendingWa ? (
          <>
            <span className="text-[12.5px] text-muted">WhatsApp opened with your message. Did you press Send there?</span>
            <Button size="sm" loading={busy} icon={<Check className="size-3.5" />} onClick={() => void markWaSent()}>Yes, I sent it</Button>
            <Button size="sm" variant="ghost" onClick={() => setPendingWa(false)}>Not yet</Button>
          </>
        ) : (
          <>
            <Button loading={busy} icon={ch === "whatsapp" ? <MessageCircle className="size-4" /> : <Send className="size-4" />} onClick={() => void go()}
              className={ch === "whatsapp" ? "!bg-emerald-600 hover:!bg-emerald-700" : ""}>
              {ch === "email" ? "Send email" : waDirect ? "Send on WhatsApp" : "Open in WhatsApp"}
            </Button>
            <span className="text-[11.5px] text-muted">
              {ch === "email" ? `Goes to ${l.email} from your Gmail.`
                : waDirect ? "Sent from Vibly's WhatsApp number (free: they wrote within 24 hours)."
                : "Opens WhatsApp with this message typed in. You press Send there (free)."}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
