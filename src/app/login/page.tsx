"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { api } from "@/lib/client";

const inputCls = "h-12 w-full rounded-[10px] border border-[var(--l-line)] bg-white px-4 text-[14px] outline-none transition focus:border-[var(--l-accent)] focus:ring-4 focus:ring-[#2563eb]/10";

/** Team sign-in. On first run (no team accounts yet) it creates the first account instead. */
export default function LoginPage() {
  const router = useRouter();
  const [setup, setSetup] = useState<boolean | null>(null);
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);
  const [sentNote, setSentNote] = useState("");
  useEffect(() => {
    let live = true;
    fetch("/api/auth/me").then((r) => r.json()).then((m: { user: unknown; setupNeeded: boolean }) => {
      if (!live) return;
      if (m.user) router.replace("/overview");
      else setSetup(m.setupNeeded);
    });
    return () => { live = false; };
  }, [router]);

  const sendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ message: string }>("/api/auth/forgot", { body: { email: f.email } });
      setSentNote(r.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(setup ? "/api/auth/setup" : "/api/auth/login", { body: f });
      router.replace("/overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <div className="landing grid min-h-screen place-items-center bg-transparent px-5">
      <div className="w-full max-w-[420px] rounded-[10px] bg-white/90 p-8 shadow-2xl shadow-blue-900/20 backdrop-blur">
        <p className="text-[22px] font-bold tracking-[-0.02em]">Vibly</p>
        <p className="mt-1 text-[13px] text-[var(--l-body)]">AI client outreach agent</p>
        <h1 className="mt-6 text-[28px] font-bold leading-[1.1] tracking-[-0.02em]">{setup ? "Create the first team account" : forgot ? "Reset your password" : "Sign in"}</h1>
        {setup === null ? <Loader2 className="mt-8 size-6 animate-spin" /> : forgot ? (
          <form onSubmit={(e) => void sendReset(e)} className="mt-8 space-y-3">
            <p className="text-[13.5px] text-[var(--l-body)]">Enter your team email. We&apos;ll send you a link to set a new password.</p>
            <input className={inputCls} required type="email" autoComplete="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            {sentNote && <p className="rounded-[10px] bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{sentNote}</p>}
            {error && <p className="rounded-[10px] bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
            <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--l-accent)] text-[14px] font-semibold text-white disabled:opacity-70">
              {busy && <Loader2 className="size-5 animate-spin" />}Send reset link
            </button>
            <button type="button" onClick={() => { setForgot(false); setError(""); setSentNote(""); }} className="w-full text-center text-[13px] font-medium text-[var(--l-accent)] hover:underline">Back to sign in</button>
          </form>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="mt-8 space-y-3">
            {setup && <input className={inputCls} placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
            <input className={inputCls} required type="email" autoComplete="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <input className={inputCls} required type="password" autoComplete={setup ? "new-password" : "current-password"} minLength={setup ? 8 : 1} placeholder={setup ? "Password (8+ characters)" : "Password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            {error && <p className="rounded-[10px] bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
            <button type="submit" disabled={busy} className="group flex h-12 w-full items-center justify-between rounded-[10px] bg-[var(--l-accent)] pl-5 pr-1.5 text-[14px] font-semibold text-white shadow-sm shadow-[#2563eb]/30 disabled:opacity-70">
              {setup ? "Create account" : "Sign in"}
              <span className="grid size-9 place-items-center rounded-[10px] bg-white/20 transition duration-300 group-hover:rotate-45">{busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUpRight className="size-5" />}</span>
            </button>
            {!setup && <button type="button" onClick={() => { setForgot(true); setError(""); }} className="w-full pt-1 text-center text-[13px] font-medium text-[var(--l-accent)] hover:underline">Forgot password?</button>}
            {!setup && <p className="text-center text-[12px] text-[var(--l-body)]">New to the team? Ask the workspace owner to add you. You&apos;ll get an email to set your password.</p>}
          </form>
        )}
      </div>
    </div>
  );
}
