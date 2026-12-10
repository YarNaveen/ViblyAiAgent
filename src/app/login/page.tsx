"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { ApiError, api } from "@/lib/client";
import { AuthShell, authButton, authInput, authLabel, authLink } from "@/components/auth-shell";
import type { Mood } from "@/components/friday-stage";

type Mode = "signin" | "signup" | "code" | "pending" | "forgot" | "setup";

const TITLE: Record<Mode, [string, string]> = {
  signin: ["Welcome back", "Enter your email and password to open Vibly"],
  signup: ["Create account", "Join your team on Vibly. We'll send a code to confirm your email."],
  code: ["Check your email", "Enter the 6-digit code we sent you"],
  pending: ["Almost there", "Your email is confirmed"],
  forgot: ["Forgot password", "Enter your email and we'll send you a reset link"],
  setup: ["Create the first account", "You'll be the owner of this Vibly workspace"],
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
const firstName = (s: string) => s.trim().split(/\s+/)[0] || "";

/** Sign in, sign up (with an email code and owner approval), forgot password, first-run setup. */
export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(null);
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [mood, setMood] = useState<Mood>("greet");
  const [say, setSay] = useState("Hi! I'm FRIDAY 👋");
  const [field, setField] = useState<"name" | "email" | "password" | null>(null);
  const [wait, setWait] = useState(0);
  const greeted = useRef(false);

  useEffect(() => {
    let live = true;
    fetch("/api/auth/me").then((r) => r.json()).then((m: { user: unknown; setupNeeded: boolean }) => {
      if (!live) return;
      if (m.user) return router.replace("/overview");
      setMode(m.setupNeeded ? "setup" : "signin");
      if (!greeted.current) {
        greeted.current = true;
        setSay(`${greeting()}! I'm FRIDAY, your AI outreach agent 👋`);
        setTimeout(() => { if (live) { setMood((x) => (x === "greet" ? "idle" : x)); setSay((s) => (s.startsWith(greeting()) ? "Sign in and let's find new clients today." : s)); } }, 3800);
      }
    }).catch(() => setMode("signin"));
    return () => { live = false; };
  }, [router]);

  // Resend-code countdown.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  /** FRIDAY follows the field you are in. */
  const react = (fld: typeof field, value = "") => {
    setField(fld);
    if (busy) return;
    if (fld === "name") { setMood("name"); setSay(value.trim() ? `Nice to meet you, ${firstName(value)}! 😊` : "Hi there! What's your name?"); }
    else if (fld === "email") { setMood("email"); setSay(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) ? "Got it! That looks right 😊" : "Type your email, I'll wait 😊"); }
    else if (fld === "password") { setMood(show ? "peek" : "password"); setSay(show ? "Your password is showing… I'm trying not to look 👀" : "I'm not looking! 🙈"); }
    else if (mode === "forgot") { setMood("forgot"); setSay("No worries, it happens to everyone!"); }
    else { setMood("idle"); setSay(mode === "signup" ? "Let's get you set up ✨" : "Ready when you are."); }
  };
  const set = (k: "name" | "email" | "password") => (e: React.ChangeEvent<HTMLInputElement>) => {
    setF({ ...f, [k]: e.target.value });
    if (error) setError("");
    react(k, e.target.value);
  };
  const go = (m: Mode) => {
    setMode(m); setError(""); setNote(""); setShow(false);
    const lines: Partial<Record<Mode, [Mood, string]>> = {
      signin: ["idle", "Welcome back! Sign in to continue."],
      signup: ["greet", "Yay, a new teammate! Let's get you set up ✨"],
      forgot: ["forgot", "No worries, it happens to everyone! Enter your email."],
    };
    const l = lines[m];
    if (l) { setMood(l[0]); setSay(l[1]); }
  };
  const fail = (err: unknown, line = "Oh no, that didn't work 😢 Let's try again.") => {
    setError(err instanceof Error ? err.message : "Something went wrong");
    setMood("error"); setSay(line);
  };
  const celebrate = (line: string, then: () => void) => {
    setMood("success"); setSay(line);
    setTimeout(then, 1900);
  };

  const signIn = async () => {
    try {
      const r = await api<{ name?: string }>("/api/auth/login", { body: { email: f.email, password: f.password, remember } });
      celebrate(`Welcome back${r.name ? `, ${firstName(r.name)}` : ""}! 🎉 Let's go!`, () => router.replace("/overview"));
    } catch (err) {
      if (err instanceof ApiError && err.code === "unverified") { setMode("code"); setWait(60); setMood("code"); setSay("First, let's confirm your email. I sent you a code 📧"); setError(""); setBusy(false); return; }
      if (err instanceof ApiError && err.code === "pending") { setMode("pending"); setMood("waiting"); setSay("You're almost in! The owner just needs to approve you ⏳"); setError(""); setBusy(false); return; }
      fail(err, err instanceof ApiError && err.status === 429 ? "Let's take a short break and try again soon 😮‍💨" : "Hmm, that's not right 😢 Try again?");
      setBusy(false);
    }
  };
  const setup = async () => {
    try {
      await api("/api/auth/setup", { body: f });
      celebrate(`Welcome aboard${f.name ? `, ${firstName(f.name)}` : ""}! 🎉 Your workspace is ready.`, () => router.replace("/overview"));
    } catch (err) { fail(err); setBusy(false); }
  };
  const signUp = async () => {
    try {
      const r = await api<{ wait: number }>("/api/auth/signup", { body: f });
      setMode("code"); setWait(r.wait || 60); setCode("");
      setMood("code"); setSay(`I sent a 6-digit code to ${f.email} 📧`);
    } catch (err) {
      if (err instanceof ApiError && err.code === "pending") { setMode("pending"); setMood("waiting"); setSay("You already signed up! Waiting for the owner ⏳"); }
      else fail(err, "Hmm, something's off 😢 Check the details and try again.");
    } finally { setBusy(false); }
  };
  const forgot = async () => {
    try {
      const r = await api<{ message: string }>("/api/auth/forgot", { body: { email: f.email } });
      setNote(r.message); setMood("sent"); setSay("Done! Check your inbox for the link 📬");
    } catch (err) { fail(err, "I couldn't send it 😢 Try again in a moment."); }
    finally { setBusy(false); }
  };

  const [code, setCode] = useState("");
  const verify = async (value = code) => {
    if (value.length !== 6) return;
    setBusy(true); setError(""); setMood("working"); setSay("Checking your code…");
    try {
      await api("/api/auth/verify", { body: { email: f.email, code: value } });
      celebrate("Email confirmed! 🎉", () => { setMode("pending"); setMood("waiting"); setSay("Now the owner just needs to approve you. I'll email you! ⏳"); });
    } catch (err) { fail(err, "That code didn't work 😢 Check the email and try again."); setCode(""); }
    finally { setBusy(false); }
  };
  const resend = async () => {
    setError("");
    try {
      const r = await api<{ wait: number }>("/api/auth/verify", { body: { email: f.email, resend: true } });
      setWait(r.wait || 60); setMood("sent"); setSay("A fresh code is on its way 📬");
    } catch (err) { fail(err, "I couldn't send a new code yet ⏳"); }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(""); setField(null);
    setMood("working"); setSay(mode === "forgot" ? "Sending your link…" : mode === "signup" ? "Creating your account…" : "Let me check that…");
    if (mode === "setup") void setup();
    else if (mode === "signup") void signUp();
    else if (mode === "forgot") void forgot();
    else void signIn();
  };

  const [title, sub] = TITLE[mode || "signin"];
  return (
    <AuthShell mood={mood} say={say}>
      <h1 className="mt-6 text-center font-[family-name:var(--font-bebas)] text-[46px] uppercase leading-none tracking-[.02em]">{title}</h1>
      <p className="mt-2 text-center text-[13.5px] text-[#52525b]">{sub}</p>

      {!mode ? <div className="grid place-items-center py-16"><Loader2 className="size-6 animate-spin text-[#2563eb]" /></div>
        : mode === "code" ? (
          <div className="mt-7">
            <p className="text-center text-[13px] text-[#52525b]">Sent to <b className="text-[#18181b]">{f.email}</b></p>
            <CodeInput value={code} disabled={busy} onChange={(v) => { setCode(v); if (error) setError(""); if (v.length === 6) void verify(v); else { setMood("code"); setSay("Type the code from the email 📧"); } }} />
            {error && <p className="mt-3 rounded-[10px] bg-rose-50 px-4 py-2.5 text-[13px] text-rose-700">{error}</p>}
            <button type="button" disabled={busy || code.length !== 6} onClick={() => void verify()} className={`${authButton} mt-4`}>{busy && <Loader2 className="size-4 animate-spin" />}Verify email</button>
            <p className="mt-4 text-center text-[13px] text-[#52525b]">Didn&apos;t get it? Check spam, or{" "}
              {wait > 0 ? <span>resend in {wait}s</span> : <button type="button" onClick={() => void resend()} className={authLink}>resend code</button>}
            </p>
            <p className="mt-2 text-center text-[13px]"><button type="button" onClick={() => go("signin")} className={authLink}>Back to sign in</button></p>
          </div>
        ) : mode === "pending" ? (
          <div className="mt-7 space-y-4 text-center">
            <p className="rounded-[12px] bg-[#eff6ff] px-4 py-3 text-[13.5px] text-[#1e3a8a]">The workspace owner will approve your account. We&apos;ll email you as soon as you can sign in.</p>
            <button type="button" onClick={() => go("signin")} className={authButton}>Back to sign in</button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-4" noValidate={false}>
            {(mode === "signup" || mode === "setup") && (
              <div>
                <label className={authLabel} htmlFor="name">Name</label>
                <input id="name" className={authInput} required autoComplete="name" placeholder="Enter your name" value={f.name} onChange={set("name")} onFocus={(e) => react("name", e.target.value)} onBlur={() => react(null)} />
              </div>
            )}
            <div>
              <label className={authLabel} htmlFor="email">Email</label>
              <input id="email" className={authInput} required type="email" autoComplete="email" placeholder="Enter your email" value={f.email} onChange={set("email")} onFocus={(e) => react("email", e.target.value)} onBlur={() => react(null)} />
            </div>
            {mode !== "forgot" && (
              <div>
                <label className={authLabel} htmlFor="password">Password</label>
                <div className="relative">
                  <input id="password" className={`${authInput} pr-11`} required type={show ? "text" : "password"} minLength={mode === "signin" ? 1 : 8}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"} placeholder={mode === "signin" ? "Enter your password" : "At least 8 characters"}
                    value={f.password} onChange={set("password")} onFocus={() => react("password")} onBlur={() => react(null)} />
                  <button type="button" aria-label={show ? "Hide password" : "Show password"} onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { const s = !show; setShow(s); if (field === "password") { setMood(s ? "peek" : "password"); setSay(s ? "Your password is showing… I'm trying not to look 👀" : "I'm not looking! 🙈"); } }}
                    className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-[8px] text-[#6b7280] hover:bg-white hover:text-[#111827]">
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
            )}
            {mode === "signin" && (
              <div className="flex items-center justify-between text-[13px]">
                <label className="flex cursor-pointer items-center gap-2 text-[#3f3f46]">
                  <input type="checkbox" className="size-4 accent-[#111827]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember me
                </label>
                <button type="button" onClick={() => go("forgot")} className={authLink}>Forgot password?</button>
              </div>
            )}
            {note && <p className="rounded-[10px] bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-800">{note}</p>}
            {error && <p className="rounded-[10px] bg-rose-50 px-4 py-2.5 text-[13px] text-rose-700">{error}</p>}
            <button type="submit" disabled={busy} className={authButton}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : mode === "setup" ? "Create owner account" : "Send reset link"}
            </button>
            <p className="pt-1 text-center text-[13px] text-[#52525b]">
              {mode === "signin" && <>Don&apos;t have an account? <button type="button" onClick={() => go("signup")} className={authLink}>Sign up</button></>}
              {mode === "signup" && <>Already have an account? <button type="button" onClick={() => go("signin")} className={authLink}>Sign in</button></>}
              {mode === "forgot" && <>Remembered it? <button type="button" onClick={() => go("signin")} className={authLink}>Back to sign in</button></>}
            </p>
            {mode === "signup" && <p className="text-center text-[11.5px] text-[#71717a]">New accounts need the workspace owner&apos;s approval before they can sign in.</p>}
          </form>
        )}
    </AuthShell>
  );
}

/** Six boxes for the email code: type, paste the whole code, or move with Backspace. */
function CodeInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const put = (i: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (!digits) return;
    const next = (value.slice(0, i) + digits).slice(0, 6);
    onChange(next);
    refs.current[Math.min(next.length, 5)]?.focus();
  };
  return (
    <div className="mt-4 flex justify-center gap-2" onPaste={(e) => { e.preventDefault(); put(0, e.clipboardData.getData("text")); }}>
      {Array.from({ length: 6 }, (_, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} aria-label={`Digit ${i + 1}`} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={6} disabled={disabled} autoFocus={i === 0} value={value[i] || ""}
          onChange={(e) => put(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace") { e.preventDefault(); onChange(value.slice(0, value[i] ? i : Math.max(0, i - 1))); refs.current[Math.max(0, value[i] ? i : i - 1)]?.focus(); }
            if (e.key === "ArrowLeft") refs.current[Math.max(0, i - 1)]?.focus();
            if (e.key === "ArrowRight") refs.current[Math.min(5, i + 1)]?.focus();
          }}
          className="h-14 w-12 rounded-[12px] border border-transparent bg-[#f1f4f9] text-center text-[22px] font-bold outline-none transition focus:border-[#2563eb] focus:bg-white focus:ring-4 focus:ring-[#2563eb]/10 disabled:opacity-60" />
      ))}
    </div>
  );
}
