import { env } from "../config";
import { llmAvailable, structured, type ChatTurn } from "../llm";

/**
 * The outreach agent: writes the first message to a business and answers their replies.
 * Ground rules (also enforced in code where possible): it says it is an AI assistant, uses
 * only facts we actually found, never invents results, discounts or guarantees, and hands
 * anything unusual to a human.
 */

export type LeadFacts = {
  name: string; category: string; area: string; rating: number | null; reviews: number | null; website: string; gaps: string[];
};
/** `engine` says who wrote it: the AI model, or the fixed template when AI is off. */
export type Draft = { subject: string; body: string; sample_headline: string; sample_tagline: string; engine?: "ai" | "template" };
export type ReplyDecision = {
  intent: "interested" | "question" | "not_interested" | "unsubscribe" | "unclear" | "auto_reply";
  needs_human: boolean; reason: string; reply: string;
  /** Who decided: the AI model or the keyword rules used when AI is off. */
  engine?: "ai" | "rules";
};

const SERVICES = `What we offer (${env.outreachCompany}):
- AI-made promotional posters and short videos for Instagram, Facebook and WhatsApp, in the business's own branding and language.
- A one-page business website (menu/products, photos, map, WhatsApp and call buttons).
- Captions, a monthly content calendar and social media scheduling.
Every piece is approved by the business owner before it is published.
Pricing: there is no fixed price list. If the business is interested, our team talks with them personally and agrees the cost for their needs.`;

const RULES = `Rules you must follow:
- You are "Mitra", an AI assistant for ${env.outreachCompany}. Never pretend to be a human. A person on the team reads every conversation.
- Use only the facts given. Never invent reviews, numbers, results, awards, past clients, discounts or deadlines. No guarantees of sales or followers.
- Be warm, brief and respectful. Indian small-business owners are busy: short sentences, plain English, no jargon, no pressure tactics, no false urgency.
- Never mention any price, amount, rupee figure, plan cost or discount. If asked about cost, say our team will discuss it with them personally and ask if they'd like a call.
- Never ask for passwords, OTPs, bank or card details.
- Do not add a signature, footer or unsubscribe text: the system adds those.`;

export async function draftOutreach(f: LeadFacts): Promise<Draft> {
  if (!(await llmAvailable())) return demoDraft(f);
  const { data } = await structured<Draft>({
    system: `You write the first outreach email from ${env.outreachCompany} to a local business in India.\n${SERVICES}\n${RULES}
The email must:
- Be under 110 words, addressed to the team at the business by its name.
- Mention one or two specific gaps from the facts (for example no website) and how we help, politely.
- Say they can see sample posters, social media posts, short videos and websites we made for businesses like theirs, and include the exact placeholder {{SAMPLE_LINK}} once, on its own line. Do not say these were made for them personally.
- End with a simple yes/no question (for example "Shall I set this up for you?").
Also write sample_headline (max 5 words) and sample_tagline (max 8 words) for the sample poster: generic and true for any business of this kind. No prices, offers, discounts or claims.`,
    messages: [{ role: "user", content: JSON.stringify(f) }],
    schema: {
      type: "object", additionalProperties: false, required: ["subject", "body", "sample_headline", "sample_tagline"],
      properties: { subject: { type: "string" }, body: { type: "string" }, sample_headline: { type: "string" }, sample_tagline: { type: "string" } },
    },
    effort: "low", maxTokens: 4000, ref: "draft",
  });
  if (!data.body.includes("{{SAMPLE_LINK}}")) data.body += "\n\nYour free sample: {{SAMPLE_LINK}}";
  return { ...data, engine: "ai" };
}

function demoDraft(f: LeadFacts): Draft {
  const gap = f.gaps.find((g) => /website/i.test(g)) ? "we noticed you don't have a website yet" : f.gaps[0] ? `we noticed: ${f.gaps[0].toLowerCase()}` : "we'd love to help more people find you";
  return {
    subject: `Posters and posts for ${f.name.replace(/ \(sample\)$/, "")}`,
    body: `Hello ${f.name.replace(/ \(sample\)$/, "")} team,\n\nThis is the team at ${env.outreachCompany}. We help local ${f.category.toLowerCase() || "businesses"} in ${f.area} get more customers with ready-to-post posters, short videos and a simple website. ${gap[0].toUpperCase() + gap.slice(1)}.\n\nYou can see sample posters, social media posts, short videos and websites we made for businesses like yours here:\n{{SAMPLE_LINK}}\n\nYou approve everything before it goes live. Shall I set this up for you?`,
    sample_headline: "Now Serving Your Area",
    sample_tagline: `Visit us in ${f.area}`.slice(0, 60),
    engine: "template",
  };
}

export async function decideReply(f: LeadFacts, thread: { direction: "out" | "in"; body: string }[], joinLink: string): Promise<ReplyDecision> {
  const last = thread[thread.length - 1]?.body || "";
  if (!(await llmAvailable())) return { ...demoDecide(last, joinLink), engine: "rules" };
  const turns: ChatTurn[] = [];
  for (const m of thread) {
    const role = m.direction === "out" ? "assistant" : "user";
    if (turns.length && turns[turns.length - 1].role === role) turns[turns.length - 1].content += "\n\n" + m.body;
    else turns.push({ role, content: m.body });
  }
  if (turns[0]?.role === "assistant") turns.unshift({ role: "user", content: "(The conversation starts with our outreach email below.)" });
  const { data } = await structured<ReplyDecision>({
    system: `You reply to emails from a local business we contacted. Business facts: ${JSON.stringify(f)}\n${SERVICES}\n${RULES}
Decide the intent of their latest message:
- interested: they want to go ahead or try it. Reply thanking them and give this link where they share their business details, products and photos: ${joinLink}
- question: answer it using only the information above, then ask if they would like to start.
- not_interested: no reply needed (leave reply empty).
- unsubscribe: they ask not to be contacted. Leave reply empty.
- auto_reply: out-of-office or automatic message. Leave reply empty.
- unclear: you cannot tell, or they ask something you have no information for.
Set needs_human true for: unclear messages, complaints or anger, custom pricing or discount requests, legal questions, anything about payment problems, or any message not in English/Telugu/Hindi you cannot handle well.
Replies: under 90 words, same language as their message.`,
    messages: turns,
    schema: {
      type: "object", additionalProperties: false, required: ["intent", "needs_human", "reason", "reply"],
      properties: {
        intent: { type: "string", enum: ["interested", "question", "not_interested", "unsubscribe", "unclear", "auto_reply"] },
        needs_human: { type: "boolean" }, reason: { type: "string" }, reply: { type: "string" },
      },
    },
    effort: "medium", maxTokens: 4000, ref: "reply", tier: "fast",
  });
  return { ...data, engine: "ai" };
}

/** A short, polite follow-up for a business that hasn't answered. Free template (no AI call). */
export async function draftFollowup(f: LeadFacts, firstSubject: string): Promise<{ subject: string; body: string }> {
  const name = f.name.replace(/ \(sample\)$/, "");
  return {
    subject: firstSubject ? (/^re:/i.test(firstSubject) ? firstSubject : `Re: ${firstSubject}`) : `Following up: samples for ${name}`,
    body: `Hello ${name} team,

Just following up on my earlier message. The sample posters, social media posts and videos I shared are still here:
{{SAMPLE_LINK}}

If it's not a good time, no problem at all: reply "no" and we won't write again.`,
  };
}

function demoDecide(text: string, joinLink: string): ReplyDecision {
  const t = text.toLowerCase();
  if (/unsubscribe|stop|don't (email|contact)|do not (email|contact)|remove me/.test(t)) return { intent: "unsubscribe", needs_human: false, reason: "Asked to stop", reply: "" };
  if (/out of office|auto.?reply|away until/.test(t)) return { intent: "auto_reply", needs_human: false, reason: "Automatic reply", reply: "" };
  if (/not interested|no thanks|no thank you|not now|^\s*no\b/.test(t)) return { intent: "not_interested", needs_human: false, reason: "Declined", reply: "" };
  if (/\b(yes|interested|ok|okay|sure|go ahead|start|haan|avunu)\b/.test(t))
    return { intent: "interested", needs_human: false, reason: "Said yes", reply: `Wonderful, thank you! Please share your business details and products here, and our team will prepare your first posters and video for your approval:\n${joinLink}` };
  if (/price|cost|how much|charges|rate/.test(t))
    return { intent: "question", needs_human: true, reason: "Asked about price: discuss personally", reply: "Thank you for asking! The cost depends on what you need, so our team will discuss it with you personally. Would you like us to call you?" };
  return { intent: "unclear", needs_human: true, reason: "Could not understand the message", reply: "" };
}
