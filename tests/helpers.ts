import { insert, now, uid } from "@/lib/db";
import type { User } from "@/lib/auth";
import type { Role } from "@/lib/rbac";

export async function makeUser(role: Role = "owner"): Promise<User> {
  const id = uid("u_");
  const u = { id, email: `${id}@example.test`, name: `Test ${role}`, role, created_at: now() };
  await insert("users", { ...u, password_hash: "x" });
  return u;
}

export async function makeLead(over: Record<string, unknown> = {}) {
  const id = uid("ld_");
  const t = now();
  await insert("leads", { id, created_by: "u_test", name: "Test Bakery", token: uid("tk_"), email: "owner@bakery.example", status: "drafted", demo: 0, created_at: t, updated_at: t, ...over });
  return id;
}

export async function makeDraft(leadId: string, over: Record<string, unknown> = {}) {
  const id = uid("lm_");
  await insert("lead_messages", { id, lead_id: leadId, direction: "out", channel: "email", subject: "Hello", body: "Hi there {{SAMPLE_LINK}}", status: "draft", author: "ai", kind: "first", created_at: now(), ...over });
  return id;
}
