import { describe, it, expect } from "vitest";
import {
  aiGenerateSchema,
  createPostSchema,
  rejectPostSchema,
  schedulePostSchema
} from "@/lib/validators";
import {
  detectUnsupportedClaims,
  sanitizeHashtags,
  sanitizeText
} from "@/lib/sanitize";

describe("Content Validation & Safety Sanitization", () => {
  it("strips dangerous script tags and normalizes hashtags", () => {
    const cleaned = sanitizeText("<script>alert(1)</script>Hello <b>World</b>!");
    expect(cleaned).toBe("Hello World!");

    const tags = sanitizeHashtags(["coffee", "#Coffee", "#Specialty_Beans", "invalid!@#"]);
    expect(tags).toEqual(["#coffee", "#Specialty_Beans", "#invalid"]);
  });

  it("enforces Instagram 2,200 character limit on post creation", () => {
    const tooLong = "a".repeat(2205);
    const result = createPostSchema.safeParse({
      title: "IG Post",
      platform: "INSTAGRAM",
      topic: "Coffee",
      tone: "Warm",
      caption: tooLong,
      cta: "Visit us!"
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("2,200");
    }
  });

  it("rejects scheduling timestamps in the past", () => {
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const res = schedulePostSchema.safeParse({ scheduledFor: pastIso });
    expect(res.success).toBe(false);
  });

  it("requires a substantive rejection reason", () => {
    expect(rejectPostSchema.safeParse({ reason: "no" }).success).toBe(false);
    expect(rejectPostSchema.safeParse({ reason: "Needs factual product details." }).success).toBe(true);
  });

  it("flags unsupported claims not present in business description", () => {
    const businessContext = "Verdant Roasters Co. is a small-batch coffee shop.";
    const warnings = detectUnsupportedClaims(
      "We are the #1 coffee shop in the world with 100% guaranteed results and FDA approved beans!",
      businessContext
    );
    expect(warnings.length).toBeGreaterThanOrEqual(3);

    const safeWarnings = detectUnsupportedClaims(
      "Visit our small-batch coffee shop for fresh espresso.",
      businessContext
    );
    expect(safeWarnings).toHaveLength(0);
  });

  it("validates AI generator brief completeness", () => {
    const invalid = aiGenerateSchema.safeParse({
      businessName: "Cafe",
      businessDescription: "Short",
      industry: "Food",
      topic: "Tea",
      targetAudience: "Locals",
      tone: "Friendly",
      platform: "FACEBOOK"
    });
    expect(invalid.success).toBe(false);
  });
});
