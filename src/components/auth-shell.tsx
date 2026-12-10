"use client";
import { RobotHead } from "robot-heads";
import { FridayStage, type Mood } from "./friday-stage";

/**
 * Sign-in layout: a sky background, one wide card. Left: FRIDAY reacting to what you do, with
 * the tagline. Right: the form. On phones FRIDAY sits small above the form.
 */
export function AuthShell({ mood, say, children }: { mood: Mood; say: string; children: React.ReactNode }) {
  return (
    <div className="auth-sky flex min-h-screen items-center justify-center px-4 py-8 text-[#18181b]">
      <div className="grid w-full max-w-[1040px] overflow-hidden rounded-[28px] bg-white shadow-[0_40px_80px_-30px_rgba(30,64,175,.45)] md:grid-cols-[1.05fr_1fr]">
        <aside className="auth-scene relative hidden min-h-[600px] flex-col items-center overflow-hidden pt-14 md:flex">
          <span className="auth-cloud left-[-40px] top-[40px] h-[90px] w-[220px]" />
          <span className="auth-cloud right-[-30px] top-[120px] h-[70px] w-[170px] opacity-80" />
          <span className="auth-cloud left-[30%] top-[-30px] h-[80px] w-[200px] opacity-70" />
          <div className="relative z-[1]"><FridayStage mood={mood} say={say} size={210} /></div>
          <span className="auth-hill" />
          <div className="absolute bottom-8 left-8 z-[1] text-white">
            <p className="font-[family-name:var(--font-bebas)] text-[56px] leading-[.92] tracking-[.01em] drop-shadow-[0_4px_14px_rgba(15,23,42,.35)]">Find.<br />Connect. Grow.</p>
            <p className="mt-2 text-[13px] font-medium text-white/85">FRIDAY, your AI outreach agent</p>
          </div>
        </aside>
        <main className="flex flex-col justify-center px-6 py-10 sm:px-12">
          <div className="mx-auto w-full max-w-[380px]">
            <div className="flex flex-col items-center">
              <div className="md:hidden"><FridayStage mood={mood} say={say} size={110} compact /></div>
              <div className="hidden items-center gap-2 md:flex">
                <RobotHead state="idle" size={34} antenna={false} floorShadow={false} static aria-label="Vibly" />
                <span className="text-[15px] font-bold tracking-[.06em]">VIBLY</span>
              </div>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export const authInput = "h-11 w-full rounded-[10px] border border-transparent bg-[#f1f4f9] px-4 text-[14px] outline-none transition placeholder:text-[#9aa3b2] focus:border-[#2563eb] focus:bg-white focus:ring-4 focus:ring-[#2563eb]/10";
export const authLabel = "mb-1.5 block text-[13px] font-semibold text-[#27272a]";
export const authButton = "flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#111827] text-[14px] font-semibold text-white transition hover:bg-black disabled:opacity-60";
export const authLink = "font-semibold text-[#111827] underline-offset-2 hover:underline";
