"use client";
import { use, useState } from "react";
import { useApi } from "@/lib/client";
import { Check, Loader2 } from "lucide-react";

export default function Unsubscribe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const company = useApi<{ company: string }>(`/api/public/lead/${token}`).data?.company || "us";
  const go = async () => {
    setState("busy");
    await fetch(`/api/public/lead/${token}/unsubscribe`, { method: "POST" }).catch(() => null);
    setState("done");
  };
  return (
    <div className="landing grid min-h-screen place-items-center px-5">
      <div className="w-full max-w-[460px] rounded-[10px] bg-white p-8 text-center">
        {state === "done" ? (
          <>
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-[var(--l-green)] text-white"><Check className="size-6" /></span>
            <h1 className="mt-5 text-[26px] font-medium tracking-[-0.02em]">You won&apos;t hear from us again</h1>
            <p className="mt-2 text-[15px] text-[var(--l-body)]">Your email has been removed from our outreach list. Sorry for the trouble.</p>
          </>
        ) : (
          <>
            <h1 className="text-[26px] font-medium tracking-[-0.02em]">Stop emails from {company}?</h1>
            <p className="mt-2 text-[15px] text-[var(--l-body)]">We&apos;ll remove your business email from our outreach list right away.</p>
            <button onClick={() => void go()} disabled={state === "busy"} className="mt-6 inline-flex h-12 items-center gap-2 rounded-[10px] bg-[#232825] px-7 text-[15px] font-medium text-white">
              {state === "busy" && <Loader2 className="size-4 animate-spin" />}Yes, stop emails
            </button>
          </>
        )}
        <p className="mt-6 text-[13px] text-[var(--l-body)]">{company === "us" ? "" : company}</p>
      </div>
    </div>
  );
}
