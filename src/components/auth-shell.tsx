"use client";
import { RobotHead } from "robot-heads";
import { MessageSquareText, Search, ShieldCheck } from "lucide-react";
import { FridayStage, type Mood } from "./friday-stage";

const SPARKS: [string, string, string][] = [
  ["12%", "22%", "0s"], ["84%", "16%", "1.1s"], ["22%", "64%", "2.2s"], ["90%", "58%", ".6s"], ["58%", "9%", "1.7s"],
  ["93%", "90%", "2.6s"], ["70%", "78%", ".3s"], ["40%", "30%", "1.4s"],
];

/**
 * Sign-in layout, full screen: left half is FRIDAY's stage (reacting to what you do), right half
 * the form. On phones FRIDAY sits in a short band above the form.
 */
export function AuthShell({ mood, say, children }: { mood: Mood; say: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-[#fbfcff] text-[#18181b] md:grid-cols-2">
      <aside className="auth-stage relative flex flex-col overflow-hidden px-6 pb-7 pt-5 md:sticky md:top-0 md:h-dvh md:px-12 md:pb-12 md:pt-10">
        <span className="auth-orb left-[-10%] top-[-8%] h-[45%] w-[55%] bg-[#6366f1]" />
        <span className="auth-orb bottom-[-12%] right-[-10%] h-[45%] w-[55%] bg-[#0ea5e9] [animation-delay:-6s]" />
        <span className="auth-orb right-[10%] top-[30%] h-[25%] w-[30%] bg-[#c026d3] !opacity-30 [animation-delay:-11s]" />
        <span className="auth-dots" />
        {SPARKS.map(([l, t, d]) => <span key={l + t} className="auth-spark" style={{ left: l, top: t, animationDelay: d }} />)}

        <div className="relative z-[1] flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-[11px] bg-white/10 ring-1 ring-white/20 backdrop-blur">
            <RobotHead state="idle" size={26} antenna={false} floorShadow={false} static interactive={false} aria-hidden />
          </span>
          <span className="text-[15px] font-bold tracking-[.14em]">VIBLY</span>
        </div>

        <div className="relative z-[1] flex flex-1 items-center justify-center pt-3 md:pt-0">
          <div className="relative">
            <span className="auth-halo" />
            <span className="auth-ring hidden md:block" />
            <div className="relative hidden md:block"><FridayStage mood={mood} say={say} size={250} /></div>
            <div className="relative md:hidden"><FridayStage mood={mood} say={say} size={120} compact /></div>
          </div>
        </div>

        <div className="relative z-[1] hidden md:block">
          <p className="font-[family-name:var(--font-bebas)] text-[60px] leading-[.9] tracking-[.01em]">
            Find. Connect.<br /><span className="bg-gradient-to-r from-[#93c5fd] via-[#c4b5fd] to-[#f0abfc] bg-clip-text text-transparent">Grow.</span>
          </p>
          <p className="mt-3 max-w-[440px] text-[14px] leading-relaxed text-white/70">FRIDAY, your AI outreach agent, finds new businesses, writes the first message and waits for your OK.</p>
          <div className="mt-5 flex flex-wrap gap-2 text-[12.5px] font-medium text-white/85">
            <span className="auth-chip flex items-center gap-1.5 rounded-full px-3 py-1.5"><Search className="size-3.5" />Finds clients</span>
            <span className="auth-chip flex items-center gap-1.5 rounded-full px-3 py-1.5"><MessageSquareText className="size-3.5" />Writes messages</span>
            <span className="auth-chip flex items-center gap-1.5 rounded-full px-3 py-1.5"><ShieldCheck className="size-3.5" />You approve</span>
          </div>
        </div>
      </aside>

      <main className="auth-panel relative flex flex-col px-6 py-8 sm:px-12 md:min-h-dvh">
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
        <p className="mt-8 flex items-center justify-center gap-1.5 text-[12px] text-[#94a3b8]">
          <ShieldCheck className="size-3.5" />Secure sign-in · Vibly
        </p>
      </main>
    </div>
  );
}

/** The heading over each form: a small eyebrow, a big title and one line under it. */
export function AuthTitle({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: React.ReactNode }) {
  return (
    <div>
      {eyebrow && <p className="text-[12px] font-semibold uppercase tracking-[.16em] text-[#6366f1]">{eyebrow}</p>}
      <h1 className="mt-1.5 font-[family-name:var(--font-bebas)] text-[52px] uppercase leading-[.95] tracking-[.015em] text-[#0f172a]">{title}</h1>
      {sub && <p className="mt-2 text-[14px] leading-relaxed text-[#64748b]">{sub}</p>}
    </div>
  );
}

export const authInput = "peer h-12 w-full rounded-[12px] border border-[#e4e8f0] bg-white pl-11 pr-4 text-[14.5px] shadow-[0_1px_2px_rgba(15,23,42,.04)] outline-none transition placeholder:text-[#9aa3b2] hover:border-[#cbd3e1] focus:border-[#6366f1] focus:ring-4 focus:ring-[#6366f1]/15";
export const authIcon = "pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-[#94a3b8] transition peer-focus:text-[#6366f1]";
export const authLabel = "mb-1.5 block text-[13px] font-semibold text-[#27272a]";
export const authButton = "flex h-12 w-full items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[#2563eb] via-[#4f46e5] to-[#7c3aed] text-[14.5px] font-semibold text-white shadow-[0_12px_24px_-10px_rgba(79,70,229,.7)] transition hover:brightness-110 active:scale-[.99] disabled:opacity-60";
export const authLink = "font-semibold text-[#4f46e5] underline-offset-2 hover:underline";
