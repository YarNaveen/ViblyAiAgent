"use client";
import clsx from "clsx";
import { Check, ChevronDown, Search } from "lucide-react";
import { Children, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ReactElement, type ReactNode, type SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";

/**
 * The app's dropdown. Same props as a normal <select> with <option> children (so every form keeps
 * working), but drawn in the app's own style: a short panel that always fits on screen, with a
 * search box when there are many choices, and full keyboard support.
 */
type Opt = { value: string; label: string; disabled: boolean };
/** `plain`: no box of its own (for dropdowns that sit inside a bar or a tab row and style themselves). */
type Props = SelectHTMLAttributes<HTMLSelectElement> & { searchPlaceholder?: string; plain?: boolean };

const textOf = (n: ReactNode): string =>
  typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textOf).join("") : isValidElement(n) ? textOf((n.props as { children?: ReactNode }).children) : "";

function optionsOf(children: ReactNode): Opt[] {
  const out: Opt[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
    if (el.type === "option") {
      const label = textOf(el.props.children);
      out.push({ value: String(el.props.value ?? label), label, disabled: Boolean(el.props.disabled) });
    } else if (el.props.children) out.push(...optionsOf(el.props.children)); // fragments, optgroups
  });
  return out;
}

const SEARCH_FROM = 9; // show the search box when there are this many choices or more

export function Select({ className, children, value, defaultValue, onChange, disabled, name, searchPlaceholder, plain, ...rest }: Props) {
  const options = useMemo(() => optionsOf(children), [children]);
  const [inner, setInner] = useState(String(defaultValue ?? options[0]?.value ?? ""));
  const current = value !== undefined ? String(value) : inner;
  const selected = options.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxH: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const searchable = options.length >= SEARCH_FROM;

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    // A disabled, empty choice is a placeholder ("More…", "Choose…"): shown on the button, not in the list.
    const real = options.filter((o) => !(o.disabled && o.value === ""));
    if (!t) return real;
    // Names that start with the search come first.
    return real.filter((o) => o.label.toLowerCase().includes(t)).sort((a, b) => Number(!a.label.toLowerCase().startsWith(t)) - Number(!b.label.toLowerCase().startsWith(t)));
  }, [options, q]);

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(Math.max(r.width, 220), window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const want = 320;
    // Open upwards only when there isn't room below.
    if (below < Math.min(want, 220) && above > below) setPos({ left, width, bottom: window.innerHeight - r.top + 6, maxH: Math.min(want, above) });
    else setPos({ left, width, top: r.bottom + 6, maxH: Math.min(want, Math.max(160, below)) });
  }, []);

  const show = () => {
    if (disabled) return;
    setQ("");
    setActive(Math.max(0, options.filter((o) => !(o.disabled && o.value === "")).findIndex((o) => o.value === current)));
    place();
    setOpen(true);
  };
  const close = (focus = true) => { setOpen(false); if (focus) btn.current?.focus(); };
  const choose = (o: Opt) => {
    if (o.disabled) return;
    if (value === undefined) setInner(o.value);
    onChange?.({ target: { value: o.value, name: name || "" }, currentTarget: { value: o.value, name: name || "" } } as unknown as ChangeEvent<HTMLSelectElement>);
    close();
  };

  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    const move = (e: Event) => { if (!panel.current?.contains(e.target as Node)) place(); };
    window.addEventListener("mousedown", down);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", move, true);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("resize", place); window.removeEventListener("scroll", move, true); };
  }, [open, place]);
  // Keep the highlighted choice in view.
  useEffect(() => { if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active, open]);

  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(shown.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(shown.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (shown[active]) choose(shown[active]); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <>
      <button ref={btn} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={rest["aria-label"]} title={rest.title} id={rest.id}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => { if (!open && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); } else if (open) key(e); }}
        className={clsx(plain
          ? "flex min-w-0 items-center justify-between gap-1.5 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-60"
          : "flex h-9 w-full min-w-0 items-center justify-between gap-1.5 rounded-[10px] border border-line bg-white px-3 text-left text-sm text-ink outline-none transition hover:border-zinc-300 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/10 disabled:cursor-not-allowed disabled:opacity-60", className)}>
        <span className={clsx("min-w-0 flex-1 truncate", !current && "text-muted")}>{selected?.label ?? current}</span>
        <ChevronDown className={clsx("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {name && <input type="hidden" name={name} value={current} />}
      {open && pos && createPortal(
        <div ref={panel} data-select-panel="" onKeyDown={key} style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.width, maxHeight: pos.maxH }}
          className="page-in fixed z-[80] flex flex-col overflow-hidden rounded-[10px] border border-line bg-white shadow-xl">
          {searchable && (
            <div className="flex shrink-0 items-center gap-2 border-b border-line/70 px-3">
              <Search className="size-4 shrink-0 text-muted" />
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} placeholder={searchPlaceholder || "Search…"}
                aria-label="Search the list" autoComplete="off" spellCheck={false} className="h-10 w-full min-w-0 bg-transparent text-[13.5px] outline-none placeholder:text-muted/70" />
            </div>
          )}
          <ul ref={list} id={listId} role="listbox" tabIndex={searchable ? -1 : 0} autoFocus={!searchable} className="min-h-0 flex-1 overflow-y-auto py-1 outline-none scrollbar-thin">
            {shown.length === 0 && <li className="px-3 py-3 text-[13px] text-muted">No matches for “{q}”</li>}
            {shown.map((o, i) => (
              <li key={`${o.value}|${i}`} data-i={i} role="option" aria-selected={o.value === current} aria-disabled={o.disabled}
                onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)}
                className={clsx("mx-1 flex cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-[13.5px]", o.disabled && "cursor-not-allowed opacity-50", i === active ? "bg-blue-50 text-blue-800" : "text-ink", o.value === current && "font-medium")}>
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.value === current && <Check className="size-4 shrink-0 text-blue-600" />}
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </>
  );
}
