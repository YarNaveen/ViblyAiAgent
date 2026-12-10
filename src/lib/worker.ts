import { env } from "./config";
import { kickDiscovery } from "./discovery";
import { recoverResearch, kickResearch } from "./research";
import { prepareFollowups, queuedCount, sendQueued } from "./outreach";
import { sendingEnabled } from "./flags";
import { run } from "./db";
import { checkInbox, inboxConfigured } from "./inbox";

/**
 * Background worker that runs inside the web process (no paid worker needed). All job state
 * lives in the database, so after a restart or a free-host sleep everything resumes where it
 * stopped: discovery jobs, queued research, follow-up drafts and the approved-message queue.
 */
const g = globalThis as unknown as { __viblyWorker?: NodeJS.Timeout; __viblyTicks?: number };

export async function tick() {
  g.__viblyTicks = (g.__viblyTicks ?? 0) + 1;
  await kickDiscovery();
  await kickResearch();
  // Every 30 minutes: follow-up drafts (still need approval) and housekeeping.
  if (g.__viblyTicks % 30 === 1) {
    await prepareFollowups();
    await run("DELETE FROM rate_limits WHERE reset_at < ?", new Date().toISOString());
  }
  // Every 2 minutes: email replies from businesses into their conversations.
  if (env.publicBaseUrl && inboxConfigured() && g.__viblyTicks % 2 === 1) {
    const r = await checkInbox(env.publicBaseUrl);
    if (r.error) console.error("[worker] inbox", r.error);
  }
  // Approved messages go out on their own only when sending is on and links can be built.
  if (env.publicBaseUrl && (await sendingEnabled()) && (await queuedCount()) > 0) await sendQueued(env.publicBaseUrl);
}

export function startWorker() {
  if (g.__viblyWorker || process.env.VIBLY_WORKER === "off") return;
  void recoverResearch().catch((e) => console.error("[worker] recover", e));
  g.__viblyWorker = setInterval(() => void tick().catch((e) => console.error("[worker]", e instanceof Error ? e.message : e)), 60_000);
  g.__viblyWorker.unref?.();
}
