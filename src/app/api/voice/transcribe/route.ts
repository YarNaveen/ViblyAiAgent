import { authed, HttpError } from "@/lib/api";
import { recordCost } from "@/lib/costs";
import { hit } from "@/lib/rate-limit";
import { groqProvider, groqTranscribe, groqWhisperModel } from "@/lib/ai/groq";

/**
 * Speech to text with Groq Whisper. The browser records a short clip and posts it here; the key
 * stays on the server, the audio is not stored. Without GROQ_API_KEY the app falls back to the
 * browser's own speech recognition.
 */
const MAX_BYTES = 8 * 1024 * 1024; // ~ several minutes of compressed speech; Groq's own limit is higher
const TYPES = /^audio\/(webm|ogg|mp4|mpeg|mp3|wav|x-wav|m4a|x-m4a|flac)/;

export const GET = authed(async () => ({ available: groqProvider.configured(), model: groqWhisperModel() }));

export const POST = authed(async ({ user, req }) => {
  if (!groqProvider.configured()) throw new HttpError(503, "Voice transcription is not configured (GROQ_API_KEY is missing).");
  if (!(await hit(`stt:${user.id}`, 40, 600))) throw new HttpError(429, "Too many voice requests. Please wait a few minutes.");
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_BYTES + 64 * 1024) throw new HttpError(413, "That recording is too long. Keep voice commands under a minute.");
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File) || !audio.size) throw new HttpError(400, "No audio received.");
  if (audio.size > MAX_BYTES) throw new HttpError(413, "That recording is too long. Keep voice commands under a minute.");
  if (audio.type && !TYPES.test(audio.type)) throw new HttpError(415, "Unsupported audio format.");
  const named = new File([audio], audio.name && audio.name !== "blob" ? audio.name : `speech.${/ogg/.test(audio.type) ? "ogg" : /mp4|m4a/.test(audio.type) ? "m4a" : "webm"}`, { type: audio.type || "audio/webm" });
  const lang = String(form?.get("language") || "").slice(0, 5);
  try {
    const r = await groqTranscribe(named, { language: /^[a-z]{2}$/.test(lang) ? lang : undefined, signal: req.signal });
    await recordCost("groq", "stt_requests", 1, 0, { estimated: false, ref: "voice.transcribe" });
    return { text: r.text, model: r.model };
  } catch (e) {
    const status = Number((e as { status?: number }).status) || 0;
    if (status === 429 || /rate-limited|quota|busy/i.test(String((e as Error).message))) throw new HttpError(429, "Voice transcription is busy right now. Try again in a moment, or type your request.");
    throw e;
  }
});
