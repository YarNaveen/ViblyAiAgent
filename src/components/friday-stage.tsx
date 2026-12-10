"use client";
import { useEffect, useRef } from "react";
import { RobotHead, type RobotHeadState } from "robot-heads";

/**
 * FRIDAY on the sign-in screens. Each mood is a face plus a line FRIDAY says:
 * greets on arrival, smiles while you type your email, turns around so it can't see your
 * password, celebrates (with confetti) when you're in, and looks sad when something fails.
 */
export type Mood =
  | "greet" | "idle" | "name" | "email" | "password" | "peek" | "working"
  | "success" | "error" | "code" | "sent" | "forgot";

const FACE: Record<Mood, RobotHeadState> = {
  greet: "happy", idle: "idle", name: "listening", email: "happy", password: "idle", peek: "idle",
  working: "working", success: "happy", error: "error", code: "searching", sent: "happy", forgot: "thinking",
};

export function FridayStage({ mood, say, size = 240, compact = false }: { mood: Mood; say: string; size?: number; compact?: boolean }) {
  // Password: FRIDAY turns its back. "peek" (password shown) turns a little less, glancing over its shoulder.
  const turned = mood === "password" || mood === "peek";
  return (
    <div className="relative flex flex-col items-center" aria-live="polite">
      <div key={say} className={compact ? "friday-bubble friday-bubble-sm" : "friday-bubble"} role="status">{say}</div>
      <div className={`friday-body relative ${mood === "error" ? "friday-shake" : ""} ${mood === "success" ? "friday-jump" : ""}`} style={{ width: size, height: size }}>
        <span aria-hidden className="friday-floor" />
        <div className="friday-flip" style={{ width: size, height: size }}>
          <div className={`friday-turn ${turned ? (mood === "peek" ? "peek" : "on") : ""}`}>
            <div className="friday-face">
              <RobotHead state={FACE[mood]} size={size} floorShadow={false} static={turned} interactive={!turned}
                speed={mood === "email" ? 0.7 : 1} aria-label={turned ? "FRIDAY, looking away" : `FRIDAY, ${FACE[mood]}`} />
            </div>
            <FridayBack className="friday-face friday-back" />
          </div>
        </div>
      </div>
      {mood === "success" && <Confetti />}
    </div>
  );
}

/** The back of FRIDAY's head, drawn to match the front: same shell, ears and antenna, with vents. */
function FridayBack({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden overflow="visible">
      <defs>
        <linearGradient id="fb-shell" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a6ee0" /><stop offset=".18" stopColor="#3355c4" /><stop offset=".8" stopColor="#2644a8" /><stop offset="1" stopColor="#1c3485" />
        </linearGradient>
        <linearGradient id="fb-panel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#213c97" /><stop offset="1" stopColor="#2a4ab0" />
        </linearGradient>
        <linearGradient id="fb-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8d9bb8" /><stop offset=".45" stopColor="#eef2fa" /><stop offset="1" stopColor="#a7b3cc" />
        </linearGradient>
        <radialGradient id="fb-knob" cx=".35" cy=".35" r=".7">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".6" stopColor="#cfd6e4" /><stop offset="1" stopColor="#8f9ab0" />
        </radialGradient>
      </defs>
      {/* antenna */}
      <rect x="49.3" y="16" width="1.4" height="16" rx=".7" fill="url(#fb-metal)" />
      <circle cx="50" cy="13" r="4" fill="url(#fb-knob)" />
      <rect x="45.8" y="30.8" width="8.4" height="3.8" rx="1.6" fill="url(#fb-metal)" />
      {/* ears */}
      <rect x="6.3" y="58" width="8" height="12.8" rx="3.6" fill="url(#fb-metal)" />
      <rect x="85.7" y="58" width="8" height="12.8" rx="3.6" fill="url(#fb-metal)" />
      {/* shell */}
      <rect x="12" y="33.3" width="76" height="57.5" rx="11.5" fill="url(#fb-shell)" />
      <rect x="12.6" y="33.9" width="74.8" height="56.3" rx="11" fill="none" stroke="#6f8ff0" strokeOpacity=".45" strokeWidth=".8" />
      <path d="M22 37.5 Q50 34.5 78 37.5" stroke="#ffffff" strokeOpacity=".35" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* back panel with vents and screws */}
      <rect x="23" y="44" width="54" height="36" rx="7" fill="url(#fb-panel)" stroke="#132a6e" strokeOpacity=".55" strokeWidth=".7" />
      {[52, 57, 62, 67, 72].map((y) => (
        <g key={y}>
          <rect x="33" y={y - 1.1} width="34" height="2.2" rx="1.1" fill="#142a6c" />
          <rect x="33.6" y={y + 0.9} width="32.8" height=".5" rx=".25" fill="#5b7ce0" opacity=".55" />
        </g>
      ))}
      {[[27, 48], [73, 48], [27, 76], [73, 76]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.15" fill="#9fb3ea" opacity=".8" />)}
      <text x="50" y="86.6" textAnchor="middle" fontSize="3.6" fontWeight="700" letterSpacing=".9" fill="#ffffff" opacity=".55" fontFamily="system-ui, sans-serif">FRIDAY</text>
    </svg>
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
