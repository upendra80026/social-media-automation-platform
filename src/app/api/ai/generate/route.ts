import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { aiGenerateSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { generateSocialContentWithGemini } from "@/lib/ai/gemini";
import { detectUnsupportedClaims } from "@/lib/sanitize";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await enforceRateLimit({ key: `ai:generate:${user.id}`, limit: 20, windowSeconds: 60 });

    const body = await request.json();
    const input = aiGenerateSchema.parse(body);

    const generated = await generateSocialContentWithGemini(input);
    const businessContext = `${input.businessName} ${input.businessDescription} ${input.keywords} ${input.campaignObjective}`;
    const claimWarnings = detectUnsupportedClaims(`${generated.caption} ${generated.cta}`, businessContext);

    const businessId = user.businesses[0]?.id ?? null;
    await prisma.activityLog.create({
      data: {
        userId: user.id,
        businessId,
        action: "AI_CONTENT_GENERATED",
        entityType: "AIDraft",
        entityId: businessId || user.id,
        metadata: {
          platform: input.platform,
          topic: input.topic,
          model: generated.model,
          warningCount: claimWarnings.length
        }
      }
    });

    return NextResponse.json({
      generated,
      claimWarnings
    });
  } catch (err) {
    return handleApiError(err, "/api/ai/generate");
  }
}
