import { geminiProvider } from "../ai/gemini";
import { anthropicProvider } from "../ai/anthropic";
import { claudeSearch, geminiSearch } from "./gemini-search";

/** AI-backed discovery pieces used by ./find (one object, so tests can stub them). */
export const ai = {
  geminiConfigured: () => geminiProvider.configured(), geminiSearch,
  claudeConfigured: () => anthropicProvider.configured(), claudeSearch,
  /** The AI the owner chose to run (AI_PROVIDER), lower-case; empty when automatic. */
  chosenProvider: () => (process.env.AI_PROVIDER || "").trim().toLowerCase(),
};
