import type { User } from "./auth";
import { wsOf } from "./workspace";
import { inboxConfigured } from "./inbox";
import { requestApproval } from "./approvals";
import { can } from "./rbac";
import { all, get } from "./db";
import { env } from "./config";
import { createJob, listJobs, setJobStatus, TARGET_CATEGORIES } from "./discovery";
import { llmAvailable, structured, type ChatTurn } from "./llm";
import { aiStatus } from "./ai";
import { sendingEnabled } from "./flags";
import { discoverySource, SOURCE_LABEL } from "./outreach/find";
import { draftForLeads, emailConfigured, queuedCount, sentToday } from "./outreach";
import { recoverResearch, requestResearch } from "./research";

/**
 * Vibly, the in-app AI operations assistant: greets the team, briefs them on everything that
 * is happening, explains each part of the system and carries out internal commands
 * (discovery, research, drafting). It never sends anything to a business on its own:
 * sending always needs a human to press Approve & send.
 */

export { ASSISTANT_NAME } from "./config";
import { ASSISTANT_NAME } from "./config";

export type Card = { title: string; lines: string[]; href?: string; tone?: "ok" | "warn" | "info" };
export type Reply = { reply: string; speak: string; cards?: Card[]; actions?: { label: string; href?: string; say?: string }[] };

const plural = (k: number, one: string, many = one + "s") => `${k} ${k === 1 ? one : many}`;
const first = (u: User) => (u.name || u.email).split(/[\s@]/)[0];

/* --------------------------------- Status --------------------------------- */

export async function snapshot(ws = "main") {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const since = today.toISOString();
  const [, jobs, ai, sendingOn, queued] = await Promise.all([recoverResearch(), listJobs(ws), aiStatus(), sendingEnabled(), queuedCount(ws)]);
  const source = discoverySource();
  // The database may be far from the server, so every round trip counts: one query per table
  // (conditional sums) instead of one query per number.
  const sum = (cond: string) => `SUM(CASE WHEN ${cond} THEN 1 ELSE 0 END)`;
  const [L, M, X, sent] = await Promise.all([
    get<Record<string, number | string | null>>(`SELECT COUNT(*) total,
      ${sum("created_at >= ?")} new_today,
      ${sum("status = 'new'")} fresh,
      ${sum("status = 'new' AND research_status = 'none'")} unresearched,
      ${sum("research_status = 'done'")} researched,
      ${sum("research_status IN ('queued','running')")} researching,
      ${sum("status = 'contacted'")} contacted,
      ${sum("status = 'replied'")} replied,
      ${sum("status = 'interested'")} interested,
      ${sum("status = 'onboarded'")} onboarded,
      ${sum("status IN ('contacted','replied','interested','onboarded','not_interested','unsubscribed')")} reached,
      ${sum("status IN ('replied','interested','onboarded','not_interested')")} answered,
      ${sum("email != ''")} with_email,
      ${sum("status IN ('not_interested','unsubscribed')")} lost
      FROM leads WHERE workspace = ?`, since, ws),
    get<Record<string, number | string | null>>(`SELECT
      COUNT(DISTINCT CASE WHEN status = 'draft' AND direction = 'out' AND needs_human = 0 THEN lead_id END) drafts,
      COUNT(DISTINCT CASE WHEN needs_human = 1 AND status = 'draft' THEN lead_id END) attention,
      ${sum("author = 'ai-reply' AND status = 'sent'")} ai_replies,
      ${sum("direction = 'out' AND status = 'sent'")} out_sent,
      ${sum("direction = 'in'")} received
      FROM lead_messages WHERE lead_id IN (SELECT id FROM leads WHERE workspace = ?)`, ws),
    get<Record<string, number | string | null>>("SELECT (SELECT COUNT(*) FROM demo_media) demos, (SELECT COUNT(*) FROM approvals a JOIN users u ON u.id = a.requested_by WHERE a.status = 'pending' AND u.workspace = ?) approvals", ws),
    sentToday(ws),
  ]);
  const v = (r: Record<string, number | string | null> | undefined, k: string) => Number(r?.[k] ?? 0) || 0;
  return {
    businesses: v(L, "total"), newToday: v(L, "new_today"), fresh: v(L, "fresh"), unresearched: v(L, "unresearched"), researched: v(L, "researched"),
    researching: v(L, "researching"), drafts: v(M, "drafts"), attention: v(M, "attention"),
    contacted: v(L, "contacted"), replied: v(L, "replied"), interested: v(L, "interested"), onboarded: v(L, "onboarded"),
    demos: v(X, "demos"), sentToday: sent, approvals: v(X, "approvals"), queued,
    reached: v(L, "reached"), answered: v(L, "answered"), withEmail: v(L, "with_email"), lost: v(L, "lost"),
    aiReplies: v(M, "ai_replies"), outSent: v(M, "out_sent"), received: v(M, "received"),
    dailyLimit: ws === "main" ? env.outreachDailyLimit : Math.min(env.workspaceDailyLimit, env.outreachDailyLimit),
    jobsRunning: jobs.filter((j) => j.status === "running"),
    jobsPaused: jobs.filter((j) => j.status === "paused"),
    jobsFailed: jobs.filter((j) => j.status === "failed"),
    ai,
    sendingOn,
    systems: [
      { key: "places", label: "Business discovery", ok: source !== "demo", on: SOURCE_LABEL[source], off: "Sample businesses only" },
      { key: "ai", label: "AI", ok: ai.state === "ready", on: `${ai.providerLabel} on`, off: ai.state === "not_configured" ? "AI provider not configured: rule-based helper only" : ai.message },
      { key: "email", label: "Email", ok: emailConfigured() && sendingOn, on: "Sending on", off: !emailConfigured() ? "Not set up: nothing is sent" : "Sending switched off: messages wait in the queue" },
      { key: "inbound", label: "Reply inbox", ok: inboxConfigured() || Boolean(env.inboundSecret || env.resendWebhookSecret), on: "Email replies arrive automatically", off: "Log replies by hand" },
    ],
  };
}
export type Snapshot = Awaited<ReturnType<typeof snapshot>>;

function greetingWord(hour: number) {
  return hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : hour < 22 ? "Good evening" : "Working late";
}

/** The opening briefing: greeting, what happened, what needs you, systems check. */
export async function briefing(user: User, hour: number) {
  const s = await snapshot(wsOf(user));
  const name = first(user);
  const hello = `${greetingWord(hour)}, ${name}.`;
  const priorities: Card[] = [];
  if (s.attention) priorities.push({ title: `${plural(s.attention, "conversation")} need${s.attention === 1 ? "s" : ""} you`, lines: ["A business replied with something I wasn't sure how to answer. Please check my draft before it goes."], href: "/leads?status=attention", tone: "warn" });
  if (s.interested) priorities.push({ title: `${plural(s.interested, "business", "businesses")} interested`, lines: ["They said yes. I've sent them the details form; follow up if they haven't filled it."], href: "/leads", tone: "ok" });
  if (s.approvals) priorities.push({ title: `${plural(s.approvals, "action")} waiting for your approval`, lines: ["I asked before doing these. Approve or reject them in the assistant."], href: "/home", tone: "warn" });
  if (s.drafts) priorities.push({ title: `${plural(s.drafts, "message")} ready for approval`, lines: ["Written and waiting. Nothing goes out until you approve."], href: "/leads", tone: "info" });
  if (s.queued && !s.sendingOn) priorities.push({ title: `${plural(s.queued, "approved message")} waiting: sending is off`, lines: ["Nothing has been sent. An owner can turn sending on when ready."], href: "/leads", tone: "info" });
  if (s.onboarded) priorities.push({ title: `${plural(s.onboarded, "vendor")} sent their details`, lines: ["Their products, prices and preferences are ready for the creative team."], href: "/leads", tone: "ok" });
  if (s.unresearched) priorities.push({ title: `${plural(s.unresearched, "new business", "new businesses")} not yet researched`, lines: ["Say “research the top 5” and I'll read their listings and websites."], href: "/leads", tone: "info" });
  for (const j of s.jobsFailed) priorities.push({ title: `A business search failed: ${j.name}`, lines: [j.error || "Unknown error"], href: "/discovery", tone: "warn" });
  if (!s.demos) priorities.push({ title: "No demos added yet", lines: ["Vendors see your best work on their sample page. Add a few videos, posters or websites."], href: "/demos", tone: "warn" });

  const overview = s.businesses
    ? `You have ${plural(s.businesses, "business", "businesses")} in the pipeline${s.newToday ? `, ${s.newToday} found today` : ""}. ${s.researched} researched, ${s.contacted + s.replied + s.interested + s.onboarded} contacted, ${s.replied + s.interested + s.onboarded} replied and ${s.onboarded} onboarded.`
    : "The pipeline is empty. Tell me a type of business and a city, and I'll start discovering.";
  const running = s.jobsRunning.length ? ` ${plural(s.jobsRunning.length, "business search", "business searches")} running right now.` : "";
  const offline = s.systems.filter((x) => !x.ok);
  const sys = offline.length ? `${offline.length} of 4 systems are in free or off mode: ${offline.map((x) => x.label.toLowerCase()).join(", ")}.` : "All systems are online.";
  const todo = priorities.length ? `${plural(priorities.length, "thing")} need your attention. First: ${priorities[0].title.toLowerCase()}.` : "Nothing needs you right now.";

  return {
    assistant: ASSISTANT_NAME,
    hello,
    intro: `I'm ${ASSISTANT_NAME}, your AI marketing team. I find local businesses, research them, write to them with free samples, answer their replies and collect their details. You approve every message before it goes out.`,
    overview: overview + running,
    systemsLine: sys,
    todo,
    speak: `${hello} ${ASSISTANT_NAME} online. ${overview}${running} ${todo} ${sys}`,
    stats: [
      { label: "Businesses", value: s.businesses, sub: s.newToday ? `+${s.newToday} today` : "in pipeline" },
      { label: "Researched", value: s.researched, sub: s.researching ? `${s.researching} in progress` : `${s.unresearched} waiting` },
      { label: "Awaiting approval", value: s.drafts, sub: s.attention ? `${s.attention} need you` : "messages" },
      { label: "Contacted", value: s.contacted + s.replied + s.interested + s.onboarded, sub: `${s.sentToday}/${s.dailyLimit} sent today` },
      { label: "Interested", value: s.interested, sub: "said yes" },
      { label: "Onboarded", value: s.onboarded, sub: "details received" },
    ],
    pipeline: [
      { label: "Found", value: s.businesses }, { label: "Researched", value: s.researched }, { label: "Contacted", value: s.contacted + s.replied + s.interested + s.onboarded },
      { label: "Replied", value: s.replied + s.interested + s.onboarded }, { label: "Interested", value: s.interested + s.onboarded }, { label: "Onboarded", value: s.onboarded },
    ],
    priorities,
    systems: s.systems,
    ai: { state: s.ai.state, message: s.ai.message },
    sendingOn: s.sendingOn,
    jobs: [...s.jobsRunning, ...s.jobsPaused].map((j) => ({ id: j.id, name: j.name, status: j.status, added: j.added, found: j.found })),
    suggestions: suggestions(s),
  };
}

function suggestions(s: Snapshot) {
  const out: string[] = [];
  if (!s.businesses) out.push("Find restaurants in Hyderabad");
  if (s.unresearched) out.push("Research the top 5");
  if (s.attention) out.push("What needs my attention?");
  if (s.researched && s.fresh) out.push("Write messages for the top 5 researched");
  out.push("Give me a status report", "How does this work?", "Show my best leads", "Find jewellery shops in Vijayawada");
  return [...new Set(out)].slice(0, 6);
}

/* ------------------------------ Explanations ------------------------------ */

export const TOPICS: Record<string, { title: string; text: string; href?: string }> = {
  overview: {
    title: "How Vibly works",
    text: "Six steps. One: Discovery finds local businesses by city and category from OpenStreetMap (free) or Google's official business listings. Two: Research reads each business's listing and own website and writes an opportunity report, marking what is verified and what is a guess. Three: I write a short, personal message with free sample posters and your demo videos. Four: you approve, and an owner turns sending on; only then is anything sent. Five: when they reply, I read it, draft an answer for you to approve, and flag anything unclear. Six: interested businesses fill a details form, and their products and prices go to the creative team.",
  },
  discovery: { title: "Discovery", href: "/discovery", text: "Discovery searches OpenStreetMap (free) or Google Places for businesses by country, state, city and category, with filters for website, social media, rating and reviews. You can start, pause, resume or stop each search. It only uses permitted sources and never contacts anyone; found businesses land in Vendors as new." },
  research: { title: "Research", href: "/leads", text: "Research reads the business listing and up to four pages of their own website, respecting robots rules. It never opens social media profiles. The report gives an overview, their marketing presence, gaps, recommended services, a campaign idea, a first sample, a score and a confidence level. Every claim is tagged verified, with its source, or assumption." },
  vendors: { title: "Vendors", href: "/leads", text: "Vendors is your pipeline. Each business moves from new, to drafted, contacted, replied, interested and finally details received. Open any business to see its research, the conversation, your notes and the links to its sample page and details form." },
  messages: { title: "Messages and approval", href: "/leads", text: "I write each first message for one business, mentioning what I noticed about them and linking to their free sample page. Messages wait as drafts until you press Approve and send. Businesses without a public email get a message you can send yourself on WhatsApp. Every email has an unsubscribe link, and there is a daily sending limit." },
  replies: { title: "Replies", href: "/leads", text: "When a business replies, I classify it: interested, a question, not interested, or unclear. I draft answers to price and service questions and send interested businesses the details form once you approve; an owner can let me send these replies automatically. I stop if they say no or unsubscribe. Anything I'm unsure about is marked needs you." },
  demos: { title: "Demo", href: "/demos", text: "The Demo page holds your best work: videos, posters, social posts and websites. Each business's sample page shows up to six, matched to their type of business. Add a few real examples of each." },
  details: { title: "Details form", text: "When a business says yes, they get a private details form: owner, phone, products and prices, offers, opening hours and what they want made. Their answers appear in their Vendors panel and can be downloaded for the creative team." },
  safety: { title: "Safety rules", text: "I never send a message without your approval. I never scrape social media or sites that disallow it. I respect unsubscribes permanently, stay under the daily limit, and label sample data clearly. Research separates verified facts from assumptions." },
};

const TOPIC_WORDS: [RegExp, string][] = [
  [/research|report|verified|assumption/i, "research"], [/discover|find|search|job/i, "discovery"], [/vendor|pipeline|lead|status/i, "vendors"],
  [/message|approve|draft|email|whatsapp|send/i, "messages"], [/repl|answer|respond/i, "replies"], [/demo|video|upload/i, "demos"],
  [/detail|form|onboard/i, "details"], [/safe|rule|privacy|legal|spam/i, "safety"],
];

/* -------------------------------- Commands -------------------------------- */

/** A reply that asks the user to approve or reject requests (buttons say "approve ap_…"). */
export function approvalReply(text: string, pending: { approvalId: string; title: string }[]): Reply {
  return {
    reply: text,
    speak: text,
    cards: pending.map((p) => ({ title: p.title, lines: ["Waiting for your approval. Nothing happens until you approve."], tone: "warn" as const })),
    actions: pending.flatMap((p) => [{ label: `Approve: ${p.title}`.slice(0, 60), say: `approve ${p.approvalId}` }, { label: "Reject", say: `reject ${p.approvalId}` }]),
  };
}

type Intent = { intent: "status" | "attention" | "discover" | "research" | "draft" | "best" | "jobs" | "pause" | "resume" | "explain" | "send" | "chat"; category?: string; location?: string; count?: number; topic?: string; reply?: string };

function parseRules(text: string): Intent {
  const t = text.trim();
  const count = Number(t.match(/\b(\d{1,3})\b/)?.[1]) || (/\ball\b/i.test(t) ? 50 : undefined);
  const find = t.match(/\b(?:find|discover|search(?: for)?|look for|get)\s+(?:me\s+)?(?:some\s+)?(.+?)\s+(?:in|at|near|around)\s+(.+)$/i);
  if (find) return { intent: "discover", category: find[1].replace(/^\d+\s+/, ""), location: find[2].replace(/[.?!]$/, ""), count };
  if (/\b(send|email them|message them now)\b/i.test(t) && !/how|what|explain/i.test(t)) return { intent: "send" };
  if (/\b(write|draft|prepare)\b.*\b(message|email|pitch)/i.test(t)) return { intent: "draft", count };
  if (/\bresearch\b/i.test(t) && !/\b(how|what|explain)\b/i.test(t)) return { intent: "research", count };
  if (/\bpause\b/i.test(t)) return { intent: "pause" };
  if (/\b(resume|continue)\b/i.test(t)) return { intent: "resume" };
  if (/attention|needs? me|pending|to ?do|urgent|priorit/i.test(t)) return { intent: "attention" };
  if (/\b(best|top|hottest|strongest)\b.*\b(lead|business|vendor|prospect)/i.test(t)) return { intent: "best", count };
  if (/\bjobs?\b|discovery status/i.test(t)) return { intent: "jobs" };
  if (/how (does|do)|explain|what (is|are|does)|help|tour|guide|tell me about/i.test(t)) {
    const topic = TOPIC_WORDS.find(([re]) => re.test(t))?.[1] || "overview";
    return { intent: "explain", topic: /how (does|do) (this|it|vibly|everything) work|tour|^help/i.test(t) ? "overview" : topic };
  }
  if (/status|report|brief|summary|update|what'?s (up|happening|new)|how are we/i.test(t)) return { intent: "status" };
  return { intent: "chat" };
}

const INTENT_SCHEMA = {
  type: "object", additionalProperties: false, required: ["intent", "category", "location", "count", "topic", "reply"],
  properties: {
    intent: { type: "string", enum: ["status", "attention", "discover", "research", "draft", "best", "jobs", "pause", "resume", "explain", "send", "chat"] },
    category: { type: "string", description: "Business type for discover, e.g. 'Restaurants'. Empty otherwise." },
    location: { type: "string", description: "Place for discover, e.g. 'Kukatpally, Hyderabad, Telangana'. Empty otherwise." },
    count: { type: "integer", description: "How many businesses, 0 if not said." },
    topic: { type: "string", enum: ["overview", ...Object.keys(TOPICS).filter((k) => k !== "overview"), ""] },
    reply: { type: "string", description: "Only for intent=chat: your full answer, 1-4 short sentences, spoken aloud." },
  },
};

async function parseLLM(text: string, history: ChatTurn[], s: Snapshot): Promise<Intent> {
  const { data } = await structured<Intent>({
    system: `You are ${ASSISTANT_NAME}, the voice assistant of an AI marketing agency's internal operations app. You are calm, warm, precise and brief, like a capable chief of staff. Map the user's message to one intent. Use "chat" only for questions the other intents can't handle, and then answer from the facts below; never invent numbers.
Intents: status (overall report), attention (what needs the user), discover (find businesses: needs category and location), research (research top N new businesses), draft (write first messages for top N researched businesses), best (show best leads), jobs (discovery jobs), pause/resume (discovery jobs), explain (how something works; topic), send (user wants messages sent).
Facts now: ${JSON.stringify({ ...s, systems: s.systems.map((x) => `${x.label}: ${x.ok ? x.on : x.off}`), jobsRunning: s.jobsRunning.length, jobsPaused: s.jobsPaused.length, jobsFailed: s.jobsFailed.length })}
Feature notes: ${Object.values(TOPICS).map((t) => `${t.title}: ${t.text}`).join(" | ")}`,
    messages: [...history.slice(-6), { role: "user", content: text }],
    schema: INTENT_SCHEMA, effort: "low", maxTokens: 2000, ref: "assistant.intent", tier: "fast",
  });
  return { ...data, count: data.count || undefined, category: data.category || undefined, location: data.location || undefined, topic: data.topic || undefined };
}

function splitLocation(loc: string) {
  const parts = loc.split(",").map((p) => p.trim()).filter(Boolean);
  const country = parts.length >= 3 ? parts.pop()! : "India";
  if (parts.length >= 2) return { city: parts.slice(0, -1).join(", "), state: parts[parts.length - 1], country };
  return { city: parts[0] || loc, state: "", country };
}
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export async function command(user: User, text: string, history: ChatTurn[] = []): Promise<Reply> {
  const ws = wsOf(user);
  const s = await snapshot(ws);
  let it = parseRules(text);
  if ((await llmAvailable()) && (it.intent === "chat" || it.intent === "discover")) {
    try { it = await parseLLM(text, history, s); } catch { /* keep rule result */ }
  }
  const name = first(user);

  switch (it.intent) {
    case "status": {
      const b = await briefing(user, new Date().getHours());
      return { reply: `${b.overview} ${b.todo} ${b.systemsLine}`, speak: `${b.overview} ${b.todo}`, cards: b.priorities.slice(0, 4), actions: [{ label: "Open Vendors", href: "/leads" }] };
    }
    case "attention": {
      const b = await briefing(user, new Date().getHours());
      if (!b.priorities.length) return { reply: `All clear, ${name}. Nothing needs you right now.`, speak: `All clear, ${name}. Nothing needs you right now.` };
      return { reply: `Here's what needs you, most important first.`, speak: `${plural(b.priorities.length, "item")}. First: ${b.priorities[0].title}. ${b.priorities[0].lines[0]}`, cards: b.priorities };
    }
    case "discover": {
      if (!it.category || !it.location) return { reply: "Tell me the type of business and the place, for example: find bakeries in Kukatpally, Hyderabad.", speak: "Which type of business, and where?" };
      const loc = splitLocation(it.location);
      const category = titleCase(it.category);
      const job = await setJobStatus((await createJob(user.id, ws, { country: loc.country, state: loc.state, city: loc.city, categories: [category], keywords: "", filters: {}, perCategory: Math.min(60, it.count || 20) })).id, "start", user.id, ws);
      const src = discoverySource();
      const sample = src === "demo" ? " I'm using sample businesses (DISCOVERY_SOURCE=demo)." : src === "osm" ? " I'm using OpenStreetMap, which is free." : "";
      return {
        reply: `Discovery started: ${category} in ${[loc.city, loc.state, loc.country].filter(Boolean).join(", ")}, up to ${job.per_category} results. I won't contact anyone; they'll appear in Vendors as new.${sample}`,
        speak: `On it. Searching for ${category.toLowerCase()} in ${loc.city}. I'll add them to your pipeline without contacting anyone.`,
        actions: [{ label: "Watch progress", href: "/discovery" }, { label: "Research them next", say: "Research the top 5" }],
      };
    }
    case "research": {
      const k = Math.min(50, it.count || 5);
      const ids = (await all<{ id: string }>("SELECT id FROM leads WHERE workspace = ? AND status = 'new' AND research_status = 'none' ORDER BY score DESC, created_at DESC LIMIT ?", ws, k)).map((r) => r.id);
      if (!ids.length) return { reply: "There are no new, unresearched businesses. Start a discovery first, for example: find salons in Guntur.", speak: "Nothing new to research. Shall I discover some businesses first?" };
      const { queued } = await requestResearch(ids, user.id);
      return { reply: `Researching the top ${queued} new businesses by fit score. I read their listing and their own website, and mark every finding as verified or assumption. Reports appear in Vendors as each one finishes.`, speak: `Researching ${plural(queued, "business", "businesses")} now. I'll mark every finding as verified or assumption.`, actions: [{ label: "Open Vendors", href: "/leads" }] };
    }
    case "draft": {
      const k = Math.min(20, it.count || 5);
      const ids = (await all<{ id: string }>("SELECT id FROM leads WHERE workspace = ? AND status = 'new' AND research_status = 'done' ORDER BY score DESC LIMIT ?", ws, k)).map((r) => r.id);
      if (!ids.length) return { reply: "No researched businesses are waiting for a message. Say “research the top 5” first.", speak: "Nothing researched is waiting. Shall I research some first?" };
      const r = await draftForLeads(ids);
      return { reply: `I wrote ${plural(r.drafted, "message")}. They're waiting for your approval in Vendors; nothing has been sent.${r.errors.length ? ` ${r.errors.length} failed.` : ""}`, speak: `${plural(r.drafted, "message")} written and waiting for your approval. Nothing has been sent.`, actions: [{ label: "Review and approve", href: "/leads?status=drafted" }] };
    }
    case "best": {
      const k = Math.min(10, it.count || 5);
      const rows = await all<{ name: string; category: string; area: string; score: number; status: string; research_status: string; rating: number | null }>("SELECT name, category, area, score, status, research_status, rating FROM leads WHERE workspace = ? AND status NOT IN ('not_interested','unsubscribed') ORDER BY score DESC, rating DESC LIMIT ?", ws, k);
      if (!rows.length) return { reply: "No businesses yet. Try: find restaurants in Hyderabad.", speak: "Your pipeline is empty. Shall I find some businesses?" };
      return { reply: `Your top ${rows.length} by fit score:`, speak: `Your strongest lead is ${rows[0].name.replace(/ \(sample\)$/, "")}, scoring ${rows[0].score}.`, cards: rows.map((r) => ({ title: `${r.name} · ${r.score}`, lines: [`${r.category} · ${r.area}${r.rating ? ` · ${r.rating}★` : ""} · ${r.status.replace(/_/g, " ")}${r.research_status === "done" ? " · researched" : ""}`], href: "/leads", tone: "info" as const })) };
    }
    case "jobs": {
      const jobs = (await listJobs(ws)).slice(0, 6);
      if (!jobs.length) return { reply: "No business searches yet.", speak: "No business searches yet." };
      return { reply: `Your latest business searches:`, speak: `${plural(s.jobsRunning.length, "search", "searches")} running, ${s.jobsPaused.length} paused.`, cards: jobs.map((j) => ({ title: `${j.name}`, lines: [`${j.status} · ${j.found} found · ${j.added} added`], href: "/discovery", tone: j.status === "failed" ? "warn" as const : "info" as const })) };
    }
    case "pause":
    case "resume": {
      const targets = it.intent === "pause" ? s.jobsRunning : s.jobsPaused;
      for (const j of targets) await setJobStatus(j.id, it.intent, user.id, ws);
      const msg = targets.length ? `${it.intent === "pause" ? "Paused" : "Resumed"} ${plural(targets.length, "business search", "business searches")}.` : `No ${it.intent === "pause" ? "running" : "paused"} searches.`;
      return { reply: msg, speak: msg, actions: [{ label: "Discovery", href: "/discovery" }] };
    }
    case "explain": {
      const t = TOPICS[it.topic || "overview"] || TOPICS.overview;
      return { reply: t.text, speak: t.text, cards: [{ title: t.title, lines: [], href: t.href, tone: "info" }], actions: Object.entries(TOPICS).filter(([k]) => k !== (it.topic || "overview")).slice(0, 4).map(([, v]) => ({ label: v.title, say: `Explain ${v.title.toLowerCase()}` })) };
    }
    case "send": {
      const drafts = await all<{ id: string }>("SELECT m.id FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.status = 'draft' AND m.direction = 'out' AND m.needs_human = 0 AND m.channel IN ('email','whatsapp') AND l.demo = 0 ORDER BY m.created_at LIMIT 50", ws);
      if (!drafts.length || !can(user.role, "approve_send")) return { reply: "I never send messages on my own. Open Vendors, read each draft, and press Approve & send.", speak: "For safety, I never send on my own. Please review the drafts in Vendors and approve them.", actions: [{ label: "Review drafts", href: "/leads?status=drafted" }] };
      const title = `Send ${plural(drafts.length, "drafted message")}`;
      const id = await requestApproval({ kind: "request_send", title, payload: { tool: "request_send", input: { message_ids: drafts.map((d) => d.id), reason: "Requested in chat" }, tool_use_id: "" }, requestedBy: user.id });
      const off = s.sendingOn ? "" : " Sending is switched off right now, so after approval they'll wait in the queue.";
      return approvalReply(`I can send ${plural(drafts.length, "drafted message")}. Please read them in Vendors first, then approve here.${off}`, [{ approvalId: id, title }]);
    }
    default: {
      if (it.reply) return { reply: it.reply, speak: it.reply };
      return {
        reply: `I didn't catch that. I can give a status report, find businesses (“find gyms in Warangal”), research the top 5, write messages, show your best leads, pause or resume discovery, or explain any part of the system.`,
        speak: "Sorry, I didn't catch that. Try asking for a status report, or say: find gyms in Warangal.",
        actions: [{ label: "Status report", say: "Give me a status report" }, { label: "How does this work?", say: "How does this work?" }],
      };
    }
  }
}

export const CATEGORY_HINTS = TARGET_CATEGORIES;
