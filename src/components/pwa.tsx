"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, WifiOff, X } from "lucide-react";
import { cx } from "./ui";

/**
 * Installable app (PWA) support for the team app.
 *  - Adds the app manifest link, so phones and computers can install Vibly like an app.
 *    Only the team app and the login page do this: businesses opening their sample page or
 *    details form never see an "install" prompt.
 *  - Registers the service worker (public/sw.js) in production. In development it removes any
 *    old one, so stale cached files can never get in the way while building.
 */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// The browser offers installation once, possibly before React has started: keep the offer here.
let offer: PromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as PromptEvent; notify(); });
  window.addEventListener("appinstalled", () => { offer = null; notify(); });
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const isIos = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

/** Put this once on pages people may install from (team app, login). */
export function PwaSetup() {
  useEffect(() => {
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = `${BASE}/manifest.webmanifest`;
      document.head.appendChild(link);
    }
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Development: no service worker, and clear any left from testing a production build.
      navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister())).catch(() => null);
      if ("caches" in window) caches.keys().then((ks) => ks.filter((k) => k.startsWith("vibly-")).forEach((k) => void caches.delete(k))).catch(() => null);
      return;
    }
    navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/`, updateViaCache: "none" }).catch((e) => console.warn("[pwa] service worker not registered", e));
  }, []);
  return null;
}

/** "Install app" row for the sidebar. Hidden when already installed or when the browser can't install. */
export function InstallApp({ className }: { className?: string }) {
  const canPrompt = useSyncExternalStore(subscribe, () => Boolean(offer), () => false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    // Read browser-only facts after mount, so the first render matches the server's.
    queueMicrotask(() => { setInstalled(isStandalone()); setIos(isIos()); });
  }, []);
  if (installed || (!canPrompt && !ios)) return null;

  const install = async () => {
    if (offer) {
      const o = offer;
      await o.prompt();
      const { outcome } = await o.userChoice;
      if (outcome === "accepted") { offer = null; notify(); }
    } else setHelp((h) => !h);
  };
  return (
    <div className={className}>
      <button onClick={() => void install()} className="flex w-full items-center gap-2.5 rounded-[10px] border border-dashed border-blue-300 bg-blue-50/60 px-2.5 py-2 text-left text-[12.5px] text-blue-800 transition hover:bg-blue-50">
        <Download className="size-4 shrink-0" />
        <span className="min-w-0 flex-1"><span className="block font-medium">Install Vibly app</span><span className="block text-[11px] text-blue-700/80">Opens full screen, from your home screen</span></span>
      </button>
      {help && (
        <div className="relative mt-1.5 rounded-[10px] border border-line bg-white p-3 text-[12px] leading-relaxed text-ink/80 shadow-lg">
          <button onClick={() => setHelp(false)} className="absolute right-2 top-2 text-muted" aria-label="Close"><X className="size-3.5" /></button>
          On iPhone or iPad (Safari): tap <Share className="inline size-3.5 align-[-2px]" /> <b>Share</b>, then <b>Add to Home Screen</b>.
        </div>
      )}
    </div>
  );
}

/** A thin notice while the device has no connection. */
export function OfflineNotice() {
  const online = useSyncExternalStore(
    (l) => { window.addEventListener("online", l); window.addEventListener("offline", l); return () => { window.removeEventListener("online", l); window.removeEventListener("offline", l); }; },
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <div role="status" className={cx("fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-amber-500 px-3 py-1.5 text-[12.5px] font-medium text-white shadow")}>
      <WifiOff className="size-3.5" />You&apos;re offline. Changes and new messages will load when you&apos;re back online.
    </div>
  );
}
