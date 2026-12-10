"use client";
import { useEffect, useRef } from "react";
import { RobotHead, type RobotHeadState } from "robot-heads";

/**
 * FRIDAY on the sign-in screens. Each mood is a face plus a line FRIDAY says:
 * greets on arrival, smiles while you type your email, covers its eyes for your password,
 * celebrates (with confetti) when you're in, and looks sad when something fails.
 */
export type Mood =
  | "greet" | "idle" | "name" | "email" | "password" | "peek" | "working"
  | "success" | "error" | "code" | "waiting" | "sent" | "forgot";

const FACE: Record<Mood, RobotHeadState> = {
  greet: "happy", idle: "idle", name: "listening", email: "happy", password: "sleeping", peek: "thinking",
  working: "working", success: "happy", error: "error", code: "searching", waiting: "thinking", sent: "happy", forgot: "thinking",
};

export function FridayStage({ mood, say, size = 240, compact = false }: { mood: Mood; say: string; size?: number; compact?: boolean }) {
  const covering = mood === "password";
  return (
    <div className="relative flex flex-col items-center" aria-live="polite">
      <div key={say} className={compact ? "friday-bubble friday-bubble-sm" : "friday-bubble"} role="status">{say}</div>
      <div className={`friday-body relative ${mood === "error" ? "friday-shake" : ""} ${mood === "success" ? "friday-jump" : ""}`} style={{ width: size, height: size }}>
        <RobotHead state={FACE[mood]} size={size} static={covering} interactive={!covering} speed={mood === "email" ? 0.7 : 1}
          aria-label={`FRIDAY, ${FACE[mood]}`} />
        {/* Paws come up over the screen while you type your password. */}
        <span aria-hidden className={`friday-paw friday-paw-l ${covering ? "on" : ""}`} />
        <span aria-hidden className={`friday-paw friday-paw-r ${covering ? "on" : ""}`} />
      </div>
      {mood === "success" && <Confetti />}
    </div>
  );
}

/** A one-time confetti blast over the whole screen (plain canvas, no library). */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = (c.width = window.innerWidth * dpr), H = (c.height = window.innerHeight * dpr);
    const colors = ["#2563eb", "#60a5fa", "#f59e0b", "#10b981", "#ec4899", "#a855f7", "#facc15"];
    const parts = Array.from({ length: 170 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const ang = (fromLeft ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9;
      const sp = (9 + Math.random() * 12) * dpr;
      return {
        x: fromLeft ? W * 0.18 : W * 0.82, y: H * 0.78, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        w: (6 + Math.random() * 6) * dpr, h: (8 + Math.random() * 8) * dpr, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
        color: colors[i % colors.length], round: Math.random() < 0.3,
      };
    });
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = (t - start) / 1000;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 1.6) / 0.8);
      for (const p of parts) {
        p.vy += 0.38 * dpr; p.vx *= 0.99; p.vy *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 2);
        ctx.restore();
      }
      if (k < 2.4) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />;
}
