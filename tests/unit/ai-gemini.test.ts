import { describe, it, expect, vi, beforeEach } from "vitest";
import { resetEnvCache } from "@/lib/env";
import { generateSocialContentWithGemini } from "@/lib/ai/gemini";

describe("Gemini AI Content Generation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SESSION_SECRET = "unit-test-secret-key-at-least-32-chars-long";
    process.env.GEMINI_API_KEY = "";
    resetEnvCache();
  });

  it("throws explicit AI_NOT_CONFIGURED error instead of returning fake mock output when GEMINI_API_KEY is missing", async () => {
    await expect(
      generateSocialContentWithGemini({
        businessName: "Verdant Roasters",
        businessDescription: "Small-batch neighborhood coffee roastery and espresso bar.",
        industry: "Coffee",
        topic: "Weekend espresso",
        targetAudience: "Local commuters",
        tone: "Warm",
        platform: "INSTAGRAM"
      })
    ).rejects.toMatchObject({
      code: "AI_NOT_CONFIGURED",
      statusCode: 503
    });
  });

  it("enforces authentication on /api/ai/generate endpoint", async () => {
    const { UnauthorizedError } = await import("@/lib/errors");
    vi.doMock("@/lib/auth", () => ({
      requireUser: vi.fn().mockRejectedValue(new UnauthorizedError("Please sign in to continue."))
    }));

    const { POST } = await import("@/app/api/ai/generate/route");
    const req = new Request("http://localhost:3000/api/ai/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});
