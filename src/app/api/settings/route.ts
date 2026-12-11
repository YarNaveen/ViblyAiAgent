import { wsOf } from "@/lib/workspace";
import { z } from "zod";
import { authed, parseBody } from "@/lib/api";
import { audit, setSetting } from "@/lib/db";
import { aiStatus } from "@/lib/ai";
import { sendingEnabled, setAiBudgetUsd, setSendingEnabled, setTestMode, testModeOn } from "@/lib/flags";
import { env } from "@/lib/config";
import { autoReplyEnabled, baseUrl, emailConfigured, sendQueued } from "@/lib/outreach";

/** Owner switches. GET is visible to the whole team; changing them needs the owner role. */
export const GET = authed(async () => {
  const ai = await aiStatus();
  return { sendingEnabled: await sendingEnabled(), autoReply: await autoReplyEnabled(), emailConfigured: emailConfigured(), testMode: await testModeOn(), testEmail: env.testEmail, testPhone: env.testPhone, ai };
});

const Patch = z.object({
  sendingEnabled: z.boolean().optional(),
  testMode: z.boolean().optional(),
  autoReply: z.boolean().optional(),
  aiBudgetUsd: z.number().min(0).max(1000).optional(),
});

export const POST = authed(async ({ req, user }) => {
  const b = await parseBody(req, Patch);
  if (b.sendingEnabled !== undefined) await setSendingEnabled(b.sendingEnabled);
  if (b.testMode !== undefined) await setTestMode(b.testMode);
  if (b.autoReply !== undefined) await setSetting("auto_reply", b.autoReply);
  if (b.aiBudgetUsd !== undefined) await setAiBudgetUsd(b.aiBudgetUsd);
  await audit("user", "settings.change", user.id, undefined, b);
  // Turning sending on releases the approved queue now (within the daily limit).
  const released = b.sendingEnabled ? await sendQueued(baseUrl(req), wsOf(user)) : null;
  return { released, sendingEnabled: await sendingEnabled(), testMode: await testModeOn(), autoReply: await autoReplyEnabled(), ai: await aiStatus() };
}, "settings");
