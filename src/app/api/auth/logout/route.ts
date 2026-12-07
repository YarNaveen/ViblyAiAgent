import { ok } from "@/lib/api";
import { clearCookie } from "@/lib/auth";

export const POST = () => ok({ ok: true }, { headers: { "Set-Cookie": clearCookie } });
