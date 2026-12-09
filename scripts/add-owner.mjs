/**
 * Creates an owner account (or sets a new password for an existing one) in the database named by
 * DATABASE_URL in .env.local. You type the email and password yourself; the password is hidden
 * while you type and never printed or stored anywhere except as a scrambled hash.
 *
 *   npm run add-owner
 */
import crypto from "node:crypto";
import fs from "node:fs";
import readline from "node:readline";
import postgres from "postgres";

for (const line of fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const i = line.indexOf("=");
  if (i > 0 && !line.startsWith("#") && !process.env[line.slice(0, i)]) process.env[line.slice(0, i)] = line.slice(i + 1);
}
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set in .env.local"); process.exit(1); }

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); else if (s !== "\r\n" && s !== "\n") process.stdout.write("*"); };
    rl.question(question, (a) => { rl.close(); if (hidden) process.stdout.write("\n"); resolve(a.trim()); });
  });
}

const email = (await ask("Your email: ")).toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error("That is not a valid email."); process.exit(1); }
const pw = await ask("New password (at least 8 characters, hidden): ", true);
if (pw.length < 8) { console.error("The password must be at least 8 characters."); process.exit(1); }
const again = await ask("Type the password again: ", true);
if (again !== pw) { console.error("The two passwords are different. Nothing was changed."); process.exit(1); }

const salt = crypto.randomBytes(16).toString("hex");
const hash = `${salt}:${crypto.scryptSync(pw, salt, 64).toString("hex")}`;
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  const [existing] = await sql`SELECT id FROM users WHERE email = ${email}`;
  if (existing) {
    await sql`UPDATE users SET password_hash = ${hash}, session_version = COALESCE(session_version, 0) + 1 WHERE id = ${existing.id}`;
    console.log(`Password updated for ${email}. Sign in with it now.`);
  } else {
    const id = `usr_${crypto.randomUUID()}`;
    await sql`INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (${id}, ${email}, ${email.split("@")[0]}, ${hash}, 'owner', ${new Date().toISOString()})`;
    console.log(`Owner account created for ${email}. Sign in with it on your computer and on the live site.`);
  }
} finally {
  await sql.end();
}
