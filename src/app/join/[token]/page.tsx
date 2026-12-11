"use client";
import { use, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Loader2, Plus, X } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { INDUSTRIES } from "@/lib/playbooks";
import { Select } from "@/components/select";

type PublicLead = { lead: { name: string; category: string; industry: string; area: string; address: string; phone: string; email: string; status: string; demo: boolean }; company: string };
type Product = { name: string; price: string; description: string };

const inputCls = "h-[50px] w-full rounded-[10px] border border-[var(--l-line)] bg-white px-4 text-[15px] outline-none transition placeholder:text-[#9a9e9b] focus:border-[var(--l-ink)] focus:ring-4 focus:ring-black/5";
const STEPS = ["Your business", "What you sell", "How we reach you"];
const WANTS = ["Posters", "Promo videos", "Website", "Social media management"];

export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const d = useApi<PublicLead>(`/api/public/lead/${token}`);
  const l = d.data?.lead;
  if (d.error) return <Frame><p className="py-24 text-center text-lg">This link is no longer valid.</p></Frame>;
  if (!l) return <Frame><div className="grid h-[60vh] place-items-center"><Loader2 className="size-6 animate-spin" /></div></Frame>;
  return <DetailsForm token={token} lead={l} company={d.data?.company || "MarketMitra AI"} />;
}

function DetailsForm({ token, lead: l, company }: { token: string; lead: PublicLead["lead"]; company: string }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ next: string | null } | null>(null);
  const [error, setError] = useState("");
  // Prefilled from what we found publicly; the owner can change everything.
  const [f, setF] = useState({
    businessName: l.name, industry: l.industry || "general", description: "", location: l.area, address: l.address, language: "English",
    offer: "", hours: "", special: "", audience: "", ownerName: "", email: l.email, phone: l.phone, whatsapp: l.phone, consent: false, whatsappOptIn: false,
  });
  const [wants, setWants] = useState<string[]>(["Posters", "Promo videos"]);
  const [products, setProducts] = useState<Product[]>([{ name: "", price: "", description: "" }]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const next = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (step < 2) return setStep(step + 1);
    setBusy(true);
    try {
      setDone(await api<{ next: string | null }>(`/api/join/${token}`, { body: { ...f, wants, products: products.filter((p) => p.name.trim()) } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Frame>
        <div className="mx-auto max-w-[560px] px-5 py-20 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-[var(--l-green)] text-white"><Check className="size-7" /></span>
          <h1 className="mt-6 text-[36px] font-medium tracking-[-0.03em]">Thank you, {f.ownerName.split(" ")[0] || "we got it"}!</h1>
          <p className="mt-3 text-[17px] leading-relaxed text-[var(--l-body)]">Our team at {company} will prepare your first posters and video and send them to you for approval. Nothing is published without your OK.</p>
          {done.next && <a href={done.next} className="mt-8 inline-flex h-12 items-center rounded-[10px] bg-[#232825] px-7 text-[15px] font-medium text-white">Continue to MarketMitra</a>}
        </div>
      </Frame>
    );
  }

  return (
    <Frame>
      <div className="mx-auto max-w-[640px] px-5 pb-20">
        {l.status === "onboarded" && <p className="mb-6 rounded-[10px] bg-white px-4 py-3 text-sm">We already have your details. Sending this again will update them.</p>}
        <p className="text-sm font-medium text-[var(--l-body)]">Step {step + 1} of 3 · {STEPS[step]}</p>
        <div className="mt-3 flex gap-1.5">{STEPS.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-[10px] transition ${i <= step ? "bg-[var(--l-ink)]" : "bg-[var(--l-line)]"}`} />)}</div>
        <h1 className="mt-8 text-[36px] font-medium leading-[1.08] tracking-[-0.03em] sm:text-[44px]">
          {step === 0 ? "Tell us about your business" : step === 1 ? "What do you sell?" : "How can we reach you?"}
        </h1>
        <p className="mt-3 text-[16px] text-[var(--l-body)]">
          {step === 0 ? "We use this on your posters and videos." : step === 1 ? "Add your main products or services. We only use what you write here: we never make up prices or offers." : "We'll send your first designs here for approval."}
        </p>

        <form onSubmit={(e) => void next(e)} className="mt-8 space-y-4">
          {step === 0 && (
            <>
              <L t="Business name"><input className={inputCls} required value={f.businessName} onChange={set("businessName")} /></L>
              <L t="Type of business">
                <Select value={f.industry} onChange={set("industry")} className="h-10">{INDUSTRIES.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</Select>
              </L>
              <L t="Describe your business in a few lines"><textarea className={`${inputCls} h-28 py-3`} required value={f.description} onChange={set("description")} placeholder="e.g. Family-run sweet shop since 1998, famous for ghee mysore pak and fresh snacks." /></L>
              <div className="grid gap-4 sm:grid-cols-2">
                <L t="Area / city"><input className={inputCls} required value={f.location} onChange={set("location")} /></L>
                <L t="Language for your posters">
                  <Select value={f.language} onChange={set("language")} className="h-10">{["English", "Telugu", "Hindi", "Tamil", "Kannada", "Malayalam", "Marathi", "Bengali"].map((x) => <option key={x}>{x}</option>)}</Select>
                </L>
              </div>
              <L t="Full address"><input className={inputCls} value={f.address} onChange={set("address")} /></L>
              <div>
                <span className="mb-1.5 block pl-1 text-[13px] font-medium">What would you like from us?</span>
                <div className="flex flex-wrap gap-2">
                  {WANTS.map((w) => (
                    <button type="button" key={w} onClick={() => setWants(wants.includes(w) ? wants.filter((x) => x !== w) : [...wants, w])}
                      className={`flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[14px] transition ${wants.includes(w) ? "bg-[#232825] text-white" : "bg-white"}`}>
                      {wants.includes(w) && <Check className="size-3.5" />}{w}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="space-y-2">
                {products.map((p, i) => (
                  <div key={i} className="rounded-[10px] bg-white p-3">
                    <div className="flex gap-2">
                      <input className={`${inputCls} h-11`} placeholder="Product or service" value={p.name} onChange={(e) => setProducts(products.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
                      <input className={`${inputCls} h-11 w-32`} placeholder="Price (opt.)" value={p.price} onChange={(e) => setProducts(products.map((x, k) => (k === i ? { ...x, price: e.target.value } : x)))} />
                      {products.length > 1 && <button type="button" onClick={() => setProducts(products.filter((_, k) => k !== i))} className="grid size-11 shrink-0 place-items-center rounded-[10px] hover:bg-[var(--l-bg)]" aria-label="Remove"><X className="size-4" /></button>}
                    </div>
                    <input className={`${inputCls} mt-2 h-10 text-[14px]`} placeholder="Short description (optional)" value={p.description} onChange={(e) => setProducts(products.map((x, k) => (k === i ? { ...x, description: e.target.value } : x)))} />
                  </div>
                ))}
                {products.length < 30 && <button type="button" onClick={() => setProducts([...products, { name: "", price: "", description: "" }])} className="flex items-center gap-1.5 rounded-[10px] bg-white px-4 py-2 text-[14px] font-medium"><Plus className="size-4" />Add another</button>}
              </div>
              <L t="Any current offer? (optional)"><input className={inputCls} value={f.offer} onChange={set("offer")} placeholder="e.g. 10% off on orders above ₹999 this month" /></L>
              <div className="grid gap-4 sm:grid-cols-2">
                <L t="Opening hours (optional)"><input className={inputCls} value={f.hours} onChange={set("hours")} placeholder="Mon–Sat, 10am–9pm" /></L>
                <L t="Your customers (optional)"><input className={inputCls} value={f.audience} onChange={set("audience")} placeholder="Families, students…" /></L>
              </div>
              <L t="What makes you special? (optional)"><textarea className={`${inputCls} h-24 py-3`} value={f.special} onChange={set("special")} /></L>
            </>
          )}

          {step === 2 && (
            <>
              <L t="Your name"><input className={inputCls} required autoComplete="name" value={f.ownerName} onChange={set("ownerName")} /></L>
              <div className="grid gap-4 sm:grid-cols-2">
                <L t="Phone"><input className={inputCls} autoComplete="tel" value={f.phone} onChange={set("phone")} /></L>
                <L t="WhatsApp number"><input className={inputCls} value={f.whatsapp} onChange={set("whatsapp")} /></L>
              </div>
              <L t="Email (optional)"><input className={inputCls} type="email" autoComplete="email" value={f.email} onChange={set("email")} /></L>
              <label className="flex items-start gap-3 rounded-[10px] bg-white p-4 text-[14px] leading-relaxed">
                <input type="checkbox" className="mt-1 size-4 accent-[#232825]" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} required />
                <span>I allow {company} to contact me and prepare marketing content for my business using these details. Nothing is published without my approval.</span>
              </label>
              <label className="flex items-start gap-3 rounded-[10px] bg-white p-4 text-[14px] leading-relaxed">
                <input type="checkbox" className="mt-1 size-4 accent-[#232825]" checked={f.whatsappOptIn} onChange={(e) => setF({ ...f, whatsappOptIn: e.target.checked })} />
                <span>Send me updates from {company} on WhatsApp. I can stop them any time by replying STOP. (Optional)</span>
              </label>
            </>
          )}

          {error && <p className="rounded-[10px] bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

          <div className="flex items-center gap-3 pt-2">
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="grid size-[56px] shrink-0 place-items-center rounded-full bg-white" aria-label="Back"><ArrowLeft className="size-5" /></button>}
            <button type="submit" disabled={busy} className="group flex h-[56px] flex-1 items-center justify-between rounded-[10px] bg-[var(--l-accent)] pl-7 pr-2 text-[16px] font-medium text-white transition hover:-translate-y-0.5 disabled:opacity-60">
              {step < 2 ? "Continue" : "Send my details"}
              <span className="grid size-10 place-items-center rounded-full bg-white/25 transition duration-300 group-hover:rotate-45">{busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUpRight className="size-5" />}</span>
            </button>
          </div>
        </form>
      </div>
    </Frame>
  );
}

function L({ t, children }: { t: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block pl-1 text-[13px] font-medium">{t}</span>{children}</label>;
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="landing min-h-screen">
      <header className="mx-auto flex max-w-[640px] items-center px-5 py-6">
        <span className="text-[26px] font-semibold tracking-[-0.04em]">MarketMitra</span>
      </header>
      {children}
    </div>
  );
}
