import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Every test file gets its own empty local SQLite database. Never the real Supabase database,
// never a paid API, never a real send.
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "vibly-test-"));
delete process.env.DATABASE_URL;
delete process.env.RESEND_API_KEY;
delete process.env.WHATSAPP_TOKEN;
delete process.env.GOOGLE_PLACES_API_KEY;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!process.env.KEEP_TEST_ANTHROPIC) {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_AUTH_TOKEN;
}
process.env.DISCOVERY_SOURCE = "demo";
process.env.VIBLY_WORKER = "off";
process.env.OUTREACH_SENDING_ENABLED = "false";
process.env.AI_BUDGET_USD = "0";
process.env.SESSION_SECRET = "test-secret-that-is-long-enough-for-hmac";
