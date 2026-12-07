"use client";
import clsx from "clsx";
import { Loader2, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

export const cx = clsx;

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" | "dark"; size?: "sm" | "md" | "lg"; loading?: boolean; icon?: ReactNode };
export function Button({ variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap",
        size === "sm" && "h-8 px-3.5 text-xs",
        size === "md" && "h-9 px-4 text-[13px]",
        size === "lg" && "h-12 px-6 text-[15px]",
        variant === "primary" && "bg-gradient-to-b from-[#3b82f6] to-[#2563eb] text-white shadow-md shadow-blue-500/30 hover:brightness-110",
        variant === "secondary" && "bg-white text-ink border border-line shadow-sm hover:border-blue-300 hover:text-brand",
        variant === "ghost" && "text-muted hover:bg-panel-2 hover:text-ink",
        variant === "danger" && "bg-red-600 text-white hover:bg-red-700",
        variant === "dark" && "bg-[#0f1b2d] text-white shadow-md shadow-slate-900/20 hover:bg-[#1c2c44]",
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cx("rounded-[10px] bg-panel border border-line/80 shadow-[0_10px_30px_-18px_rgba(30,64,175,0.25)]", className)}>{children}</div>;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

const inputCls = "w-full rounded-[10px] border border-line bg-white px-3 py-1.5 text-sm text-ink outline-none transition placeholder:text-muted/60 hover:border-zinc-300 focus:border-brand focus:ring-4 focus:ring-brand/10";
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, "h-9", className)} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(inputCls, "min-h-[88px] resize-y", className)} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(inputCls, "h-9", className)}>{children}</select>;

export function Badge({ children, tone = "gray", className }: { children: ReactNode; tone?: "gray" | "pink" | "green" | "amber" | "red" | "blue" | "violet"; className?: string }) {
  const tones = {
    gray: "bg-panel-2 text-muted border-line", pink: "bg-brand-soft text-brand border-brand/20",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30",
    amber: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30",
    red: "bg-red-50 text-red-600 border-red-200 dark:bg-red-500/10 dark:border-red-500/30",
    blue: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/30",
    violet: "bg-brand-soft text-brand border-brand/20",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-[10px] border px-2.5 py-0.5 text-[11px] font-medium", tones[tone], className)}>{children}</span>;
}

export const STATUS_TONE: Record<string, "gray" | "pink" | "green" | "amber" | "red" | "blue" | "violet"> = {
  draft: "gray", confirmed: "blue", in_production: "violet", review: "amber", approved: "green", delivered: "green", rejected: "red",
  queued: "gray", running: "violet", succeeded: "green", failed: "red", scheduled: "blue", published: "green", archived: "gray",
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] || "gray"}>{status.replace(/_/g, " ")}</Badge>;

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("size-5 animate-spin text-muted", className)} />;
}

/** Compact page header for working pages: title and one-line description on the left, actions on the right. */
export function PageHeader({ title, subtitle, actions, icon }: { title: string; subtitle?: string; actions?: ReactNode; icon?: ReactNode; eyebrow?: string; crumb?: string }) {
  return (
    <div className="page-in flex flex-wrap items-center gap-x-4 gap-y-3">
      {icon && <div className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-[#0f1b2d] text-white shadow-md shadow-slate-900/20">{icon}</div>}
      <div className="min-w-0 flex-1">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em] text-ink">{title}</h1>
        {subtitle && <p className="truncate text-[13px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Small inline number + label chip for page headers. */
export function Chip({ label, value, dot }: { label: string; value: ReactNode; dot: string }) {
  return (
    <span className="flex items-center gap-2 rounded-[10px] border border-line bg-white px-3 py-1.5 text-[12.5px] text-muted shadow-sm">
      <span className={cx("size-2 rounded-full", dot)} />{label}<b className="font-semibold text-ink tabular-nums">{value}</b>
    </span>
  );
}

/** Button that opens a small floating panel (filters, forms) and closes on outside click or Escape. */
export function Popover({ trigger, children, align = "right", width = 320, open, onOpenChange }: { trigger: (open: boolean) => ReactNode; children: ReactNode; align?: "left" | "right"; width?: number; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  const set = useCallback((o: boolean) => { if (onOpenChange) onOpenChange(o); else setInner(o); }, [onOpenChange]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) set(false); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && set(false);
    window.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [isOpen, set]);
  return (
    <div ref={ref} className="relative">
      <div onClick={() => set(!isOpen)}>{trigger(isOpen)}</div>
      {isOpen && (
        <div className={cx("page-in absolute top-full z-40 mt-2 rounded-[10px] border border-line bg-white p-4 shadow-2xl shadow-slate-900/15", align === "right" ? "right-0" : "left-0")} style={{ width }}>
          {children}
        </div>
      )}
    </div>
  );
}

/** The white sheet with a rounded top that holds the Overview content. */
export function Sheet({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("sheet page-in -mx-4 min-h-[60vh] px-5 pb-12 pt-7 md:-mx-6 md:px-8 md:pt-8", className)}><div className="mx-auto max-w-[1440px]">{children}</div></section>;
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line bg-panel/50 px-6 py-14 text-center">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <p className="font-medium">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#0b0b10]/50 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div className={cx("page-in max-h-[90vh] w-full overflow-y-auto rounded-[10px] bg-panel border border-line p-6 shadow-2xl scrollbar-thin", wide ? "max-w-4xl" : "max-w-lg")} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-panel-2 hover:text-ink" aria-label="Close"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cx("inline-flex rounded-[10px] border border-line bg-panel p-1", className)}>
      {items.map((i) => (
        <button key={i.value} onClick={() => onChange(i.value)} className={cx("rounded-[10px] px-4 py-1.5 text-sm transition", value === i.value ? "bg-[#0f1b2d] text-white font-medium" : "text-muted hover:text-ink")}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Toasts ---------------- */
type Toast = { id: number; text: string; tone: "ok" | "error" | "info" };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={cx("page-in pointer-events-auto max-w-sm rounded-[10px] px-4 py-3 text-sm shadow-xl", t.tone === "error" ? "bg-red-600 text-white" : t.tone === "info" ? "bg-panel text-ink border border-line" : "bg-[#18181b] text-white")}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span className={cx("inline-block size-4 rounded-full border border-black/10", className)} style={{ background: color }} />;
}
