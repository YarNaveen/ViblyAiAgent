/** Exact wording shown next to the checkboxes on /join; stored with each consent record. `{company}` is filled in. */
export const CONSENT_TEXT = {
  details: { version: "details-v2", text: "I allow {company} to contact me and prepare marketing content for my business using these details. Nothing is published without my approval." },
  whatsapp: { version: "whatsapp-v1", text: "Send me updates from {company} on WhatsApp. I can stop them any time by replying STOP." },
};

export function consentText(kind: keyof typeof CONSENT_TEXT, company: string): string {
  return CONSENT_TEXT[kind].text.replaceAll("{company}", company);
}
