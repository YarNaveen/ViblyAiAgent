"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { api } from "@/lib/client";

const inputCls = "h-12 w-full rounded-[10px] border border-[var(--l-line)] bg-white px-4 text-[14px] outline-none transition focus:border-[var(--l-accent)] focus:ring-4 focus:ring-[#2563eb]/10";

/** Set a password from an emailed link: a new member's invite, or a password reset. */
export default function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const [info, setInfo] = useState<{ email: string; name: string; purpose: "invite" | "reset" } | null>(null);
  const [bad, setBad] = useState("");
  const [pw, setPw] = useState({ a: "", b: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api<{ email: string; name: string; purpose: "invite" | "reset" }>(`/api/auth/reset?token=${encodeURIComponent(token)}`)
      .then((r) => { if (live) setInfo(r); })
      .catch((e) => { if (live) setBad(e instanceof Error ? e.message : "This link is not valid"); });
    return () => { live = false; };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.a !== pw.b) return setError("The two passwords don't match");
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/reset", { body: { token, password: pw.a } });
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
        {bad ? (
          <>
            <h1 className="mt-6 text-[26px] font-bold leading-[1.1] tracking-[-0.02em]">Link not valid</h1>
            <p className="mt-3 text-[14px] text-[var(--l-body)]">{bad}</p>
            <Link href="/login" className="mt-6 inline-block text-[14px] font-medium text-[var(--l-accent)] hover:underline">Go to sign in</Link>
          </>
        ) : !info ? <Loader2 className="mt-8 size-6 animate-spin" /> : (
          <>
            <h1 className="mt-6 text-[26px] font-bold leading-[1.1] tracking-[-0.02em]">{info.purpose === "invite" ? `Welcome, ${info.name}` : "Set a new password"}</h1>
            <p className="mt-2 text-[13.5px] text-[var(--l-body)]">{info.purpose === "invite" ? "Choose a password for " : "For "}<b>{info.email}</b></p>
            <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-3">
              <input className={inputCls} required type="password" autoComplete="new-password" minLength={8} placeholder="New password (8+ characters)" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
              <input className={inputCls} required type="password" autoComplete="new-password" minLength={8} placeholder="Type it again" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
              {error && <p className="rounded-[10px] bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
              <button type="submit" disabled={busy} className="group flex h-12 w-full items-center justify-between rounded-[10px] bg-[var(--l-accent)] pl-5 pr-1.5 text-[14px] font-semibold text-white disabled:opacity-70">
                {info.purpose === "invite" ? "Set password and sign in" : "Save and sign in"}
                <span className="grid size-9 place-items-center rounded-[10px] bg-white/20">{busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUpRight className="size-5" />}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
