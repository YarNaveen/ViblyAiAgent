import { geminiProvider } from "../ai/gemini";
import { groqProvider } from "../ai/groq";
import { anthropicProvider } from "../ai/anthropic";
import { claudeSearch, geminiSearch, groqSearch } from "./gemini-search";
import { tomtomConfigured, tomtomPage } from "./tomtom";
import { aiBudgetUsd, aiSpentThisMonth } from "../flags";

/** AI-backed discovery pieces used by ./find (one object, so tests can stub them). */
export const ai = {
  geminiConfigured: () => geminiProvider.configured(), geminiSearch,
  groqConfigured: () => groqProvider.configured(), groqSearch,
  tomtomConfigured, tomtomPage,
  claudeConfigured: () => anthropicProvider.configured(), claudeSearch,
  /** Does the monthly AI budget have money left for paid Claude calls? */
  claudeBudgetOk: async () => { const [b, s] = await Promise.all([aiBudgetUsd(), aiSpentThisMonth()]); return b > 0 && s < b; },
  /** The AI the owner chose to run (AI_PROVIDER), lower-case; empty when automatic. */
  chosenProvider: () => (process.env.AI_PROVIDER || "").trim().toLowerCase(),
};
