"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { api } from "@/lib/client";
import { AuthShell, AuthTitle, authButton, authIcon, authInput, authLabel, authLink } from "@/components/auth-shell";
import type { Mood } from "@/components/friday-stage";

type Info = { email: string; name: string; purpose: "invite" | "reset" };
const firstName = (s: string) => s.trim().split(/\s+/)[0] || "";

/** Set a password from an emailed link: a new member's invite, or a password reset. */
export default function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [bad, setBad] = useState("");
  const [pw, setPw] = useState({ a: "", b: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mood, setMood] = useState<Mood>("working");
  const [say, setSay] = useState("Opening your link…");

  useEffect(() => {
    let live = true;
    api<Info>(`/api/auth/reset?token=${encodeURIComponent(token)}`)
      .then((r) => {
        if (!live) return;
        setInfo(r); setMood("greet");
        setSay(r.purpose === "invite" ? `Welcome to the team, ${firstName(r.name)}! 👋` : `Hi ${firstName(r.name)}! Let's pick a new password 🔑`);
      })
      .catch((e) => { if (live) { setBad(e instanceof Error ? e.message : "This link is not valid"); setMood("error"); setSay("Oh no, this link doesn't work any more 😢"); } });
    return () => { live = false; };
  }, [token]);

  const onPw = (k: "a" | "b") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = { ...pw, [k]: e.target.value };
    setPw(next); if (error) setError("");
    if (show) { setMood("peek"); setSay("I'm trying not to look 👀"); }
    else if (k === "b" && next.b && next.a === next.b) { setMood("email"); setSay("They match! 😊"); }
    else { setMood("password"); setSay("I'm not looking! 🙈"); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.a !== pw.b) { setError("The two passwords don't match"); setMood("error"); setSay("Those two don't match 😢 Try again?"); return; }
    setBusy(true); setError(""); setMood("working"); setSay("Saving your password…");
    try {
      await api("/api/auth/reset", { body: { token, password: pw.a } });
      setMood("success"); setSay(info?.purpose === "invite" ? "You're all set! 🎉 Welcome aboard!" : "All set! 🎉 Signing you in…");
      setTimeout(() => router.replace("/overview"), 1900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setMood("error"); setSay("That didn't work 😢 Let's try again.");
      setBusy(false);
    }
  };

  const title = bad ? "Link expired" : info?.purpose === "invite" ? "Set your password" : "New password";
  return (
    <AuthShell mood={mood} say={say}>
      <AuthTitle eyebrow={bad ? "Account help" : info?.purpose === "invite" ? "Welcome" : "Account help"} title={title}
        sub={bad ? bad : info ? <>For <b className="text-[#18181b]">{info.email}</b></> : undefined} />
      {bad ? (
        <div className="mt-7 space-y-4 text-center">
          <Link href="/login" className={`${authButton}`}>Go to sign in</Link>
          <p className="text-[12.5px] text-[#71717a]">On the sign-in page, use Forgot password? to get a new link.</p>
        </div>
      ) : !info ? <div className="grid place-items-center py-16"><Loader2 className="size-6 animate-spin text-[#2563eb]" /></div> : (
        <>
          <form onSubmit={(e) => void submit(e)} className="mt-8 space-y-4">
            <div>
              <label className={authLabel} htmlFor="pw1">New password</label>
              <div className="relative">
                <input id="pw1" className={authInput.replace("pr-4", "pr-12")} required type={show ? "text" : "password"} autoComplete="new-password" minLength={8} placeholder="At least 8 characters" value={pw.a} onChange={onPw("a")} onFocus={() => { setMood(show ? "peek" : "password"); setSay(show ? "I'm trying not to look 👀" : "I'm not looking! 🙈"); }} />
                <Lock className={authIcon} />
                <button type="button" aria-label={show ? "Hide password" : "Show password"} onMouseDown={(e) => e.preventDefault()} onClick={() => setShow(!show)}
                  className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-[8px] text-[#6b7280] hover:bg-[#f1f5f9] hover:text-[#111827]">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className={authLabel} htmlFor="pw2">Type it again</label>
              <div className="relative"><input id="pw2" className={authInput} required type={show ? "text" : "password"} autoComplete="new-password" minLength={8} placeholder="Same password again" value={pw.b} onChange={onPw("b")} onFocus={() => { setMood(show ? "peek" : "password"); setSay("I'm not looking! 🙈"); }} /><Lock className={authIcon} /></div>
            </div>
            {error && <p className="rounded-[10px] bg-rose-50 px-4 py-2.5 text-[13px] text-rose-700">{error}</p>}
            <button type="submit" disabled={busy} className={authButton}>{busy && <Loader2 className="size-4 animate-spin" />}{info.purpose === "invite" ? "Set password and sign in" : "Save and sign in"}</button>
            <p className="text-center text-[13px] text-[#52525b]"><Link href="/login" className={authLink}>Back to sign in</Link></p>
          </form>
        </>
      )}
    </AuthShell>
  );
}
