/**
 * Sanitizes user-supplied text to remove control characters and dangerous HTML/script patterns
 * while preserving readable punctuation, emojis, and hashtags for social content.
 */
export function sanitizeText(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<\/?[^>]+(>|$)/g, "")
    .trim();
}

export function sanitizeHashtags(hashtags: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of hashtags) {
    const tag = sanitizeText(raw)
      .replace(/^#+/, "")
      .replace(/[^a-zA-Z0-9_]/g, "");
    if (!tag || tag.length > 50) continue;
    const formatted = `#${tag}`;
    const lower = formatted.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      cleaned.push(formatted);
    }
  }
  return cleaned.slice(0, 30);
}

/**
 * Checks for common unsupported business claims (e.g. unverified guarantees, awards, "#1",
 * clinical/legal certifications) when not explicitly grounded in the business description.
 */
const RISKY_CLAIM_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /(?:(?<!\w)#1\b|\b(?:number\s*1|number\s*one|best\s+in\s+the\s+world|world['’]?s\s+best)\b)/i,
    reason: "Superlative ranking claim (e.g., '#1' or 'world's best')"
  },
  {
    pattern: /\b(100%\s+guaranteed|money[- ]back\s+guarantee|guaranteed\s+results|zero\s+risk)\b/i,
    reason: "Absolute guarantee claim"
  },
  {
    pattern: /\b(fda\s+approved|iso\s+certified|award[- ]winning|clinically\s+proven|scientifically\s+proven)\b/i,
    reason: "Certification, award, or clinical proof claim"
  },
  {
    pattern: /\b(\d{2,3}%\s+(?:increase|boost|growth|off|faster|higher|more))\b/i,
    reason: "Specific unverified percentage statistic"
  }
];

export function detectUnsupportedClaims(text: string, businessContext: string): string[] {
  const normalizedContext = businessContext.toLowerCase();
  const warnings: string[] = [];

  for (const { pattern, reason } of RISKY_CLAIM_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      const matchedPhrase = match[0].toLowerCase();
      if (!normalizedContext.includes(matchedPhrase)) {
        warnings.push(`${reason}: "${match[0]}" is not verified in your business profile.`);
      }
    }
  }

  return warnings;
}
