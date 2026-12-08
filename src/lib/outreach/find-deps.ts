import { geminiProvider } from "../ai/gemini";
import { geminiSearch } from "./gemini-search";

/** AI-backed discovery pieces used by ./find (one object, so tests can stub them). */
export const ai = { geminiConfigured: () => geminiProvider.configured(), geminiSearch };
