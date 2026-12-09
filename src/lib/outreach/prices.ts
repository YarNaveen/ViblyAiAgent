const PRICE = /₹|\bRs\.?\s?\d|\bINR\b|\brupees?\b|\bplans? (?:start|from|cost)|\bper month\b|\b\d+\s?\/\s?(?:month|mo)\b/i;

/**
 * Vibly never quotes prices in outreach (the team agrees cost personally), so any sentence that
 * mentions a price is removed, including from drafts written before that rule existed.
 */
export function stripPrices(body: string) {
  if (!PRICE.test(body)) return body;
  return body
    .split("\n")
    .map((line) => (PRICE.test(line) ? (line.match(/[^.!?]+[.!?]*\s*/g) || [line]).filter((s) => !PRICE.test(s)).join("").trim() : line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
