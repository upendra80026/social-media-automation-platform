import { GoogleGenAI, Type } from "@google/genai";
import { getEnv } from "@/lib/env";
import { ExternalServiceError } from "@/lib/errors";
import { sanitizeHashtags, sanitizeText } from "@/lib/sanitize";
import { logger } from "@/lib/logger";

export interface GenerateSocialContentInput {
  businessName: string;
  businessDescription: string;
  industry: string;
  topic: string;
  targetAudience: string;
  tone: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  keywords?: string;
  campaignObjective?: string;
}

export interface GeneratedSocialContentResult {
  title: string;
  caption: string;
  hashtags: string[];
  cta: string;
  suggestedPostingTime: string;
  platformNotes: string;
  clarificationNeeded: string[];
  model: string;
}

export async function generateSocialContentWithGemini(
  input: GenerateSocialContentInput
): Promise<GeneratedSocialContentResult> {
  const { GEMINI_API_KEY, GEMINI_MODEL } = getEnv();

  if (!GEMINI_API_KEY || GEMINI_API_KEY.trim().length < 10) {
    throw new ExternalServiceError(
      "Gemini AI API key is not configured on the server. Set GEMINI_API_KEY in your environment variables to generate real AI content.",
      "AI_NOT_CONFIGURED"
    );
  }

  const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

  const platformGuidance =
    input.platform === "INSTAGRAM"
      ? "Instagram: Keep the hook compelling within the first 125 characters, use clean line breaks, stay well under 2,200 characters, and suggest 5-12 targeted hashtags."
      : "Facebook: Write an engaging conversational post suitable for community discussion and link/CTA clicks, with 2-5 focused hashtags.";

  const systemInstruction = `You are a factual, brand-safe social media copywriter for SocialPilot AI.
CRITICAL GROUNDING RULES:
1. NEVER invent facts, awards, statistics, percentages, customer counts, certifications, guarantees, discounts, or business claims that are NOT explicitly stated in the supplied Business Description or Campaign details.
2. If specific proof points (pricing, launch dates, certifications, metrics) are missing, use cautious, honest wording and list what details the user could add in "clarificationNeeded".
3. Produce platform-tailored copy strictly adhering to ${platformGuidance}
4. Return valid JSON matching the exact schema.`;

  const userPrompt = `Generate a social media post draft using ONLY the factual information provided below:
- Business Name: ${input.businessName}
- Industry: ${input.industry}
- Business Description (source of truth): ${input.businessDescription}
- Target Platform: ${input.platform}
- Content Topic: ${input.topic}
- Target Audience: ${input.targetAudience}
- Preferred Tone: ${input.tone}
- Optional Keywords: ${input.keywords || "None provided"}
- Campaign Objective: ${input.campaignObjective || "General brand awareness and engagement"}`;

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        temperature: 0.6,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: "Short internal draft title (5-10 words)"
            },
            caption: {
              type: Type.STRING,
              description: "Ready-to-review social media caption grounded strictly in provided business facts"
            },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Relevant hashtags formatted with # prefix"
            },
            cta: {
              type: Type.STRING,
              description: "Clear call-to-action aligned with campaign objective"
            },
            suggestedPostingTime: {
              type: Type.STRING,
              description: "Best general posting window for the platform and audience (e.g. 'Tue-Thu, 10:00 AM - 12:00 PM local time')"
            },
            platformNotes: {
              type: Type.STRING,
              description: "Short explanation of why this format fits Facebook or Instagram"
            },
            clarificationNeeded: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Optional missing factual details the user might supply to strengthen future edits"
            }
          },
          required: [
            "title",
            "caption",
            "hashtags",
            "cta",
            "suggestedPostingTime",
            "platformNotes",
            "clarificationNeeded"
          ]
        }
      }
    });

    const rawText = response.text;
    if (!rawText) {
      throw new ExternalServiceError("Gemini returned an empty response. Please retry.", "AI_EMPTY_RESPONSE");
    }

    const parsed = JSON.parse(rawText) as Partial<GeneratedSocialContentResult>;
    if (!parsed.caption || !parsed.cta) {
      throw new ExternalServiceError("Gemini returned an incomplete draft structure. Please retry.", "AI_INVALID_RESPONSE");
    }

    return {
      title: sanitizeText(parsed.title || `${input.platform} post: ${input.topic}`).slice(0, 140),
      caption: sanitizeText(parsed.caption),
      hashtags: sanitizeHashtags(Array.isArray(parsed.hashtags) ? parsed.hashtags : []),
      cta: sanitizeText(parsed.cta),
      suggestedPostingTime: sanitizeText(parsed.suggestedPostingTime || "Weekdays 10:00 AM - 1:00 PM local time"),
      platformNotes: sanitizeText(parsed.platformNotes || ""),
      clarificationNeeded: Array.isArray(parsed.clarificationNeeded)
        ? parsed.clarificationNeeded.map((c) => sanitizeText(String(c))).filter(Boolean)
        : [],
      model: GEMINI_MODEL
    };
  } catch (err) {
    if (err instanceof ExternalServiceError) {
      throw err;
    }
    logger.error("Gemini API generation failed", {
      error: err instanceof Error ? err.message : String(err)
    });
    throw new ExternalServiceError(
      "AI generation service is currently unavailable or rejected the request. Please verify GEMINI_API_KEY and retry.",
      "AI_PROVIDER_ERROR"
    );
  }
}
