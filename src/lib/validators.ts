import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/[0-9]/, "Password must include at least one number"),
  businessName: z.string().trim().min(2, "Business name is required").max(120).optional(),
  industry: z.string().trim().min(2).max(80).optional()
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(1, "Password is required")
});

export const businessSchema = z.object({
  name: z.string().trim().min(2, "Business name must be at least 2 characters").max(120),
  industry: z.string().trim().min(2, "Industry is required").max(80),
  description: z
    .string()
    .trim()
    .min(10, "Please provide at least 10 characters describing your business")
    .max(2000),
  targetAudience: z.string().trim().max(500).optional().default(""),
  defaultTone: z.string().trim().min(2).max(60).optional().default("Professional"),
  website: z
    .string()
    .trim()
    .url("Must be a valid URL (e.g. https://example.com)")
    .optional()
    .or(z.literal(""))
});

export const socialAccountSchema = z.object({
  platform: z.enum(["FACEBOOK", "INSTAGRAM"]),
  accountName: z.string().trim().min(2, "Account name is required").max(100),
  accountHandle: z.string().trim().min(2, "Account handle is required").max(80),
  providerType: z.enum(["MOCK", "META"]).default("MOCK"),
  isConnected: z.boolean().default(true)
});

export const aiGenerateSchema = z.object({
  businessName: z.string().trim().min(2, "Business name is required").max(120),
  businessDescription: z
    .string()
    .trim()
    .min(15, "Provide enough factual business details (at least 15 characters) so AI avoids guessing")
    .max(2000),
  industry: z.string().trim().min(2, "Business industry is required").max(80),
  topic: z.string().trim().min(3, "Content topic is required").max(300),
  targetAudience: z.string().trim().min(2, "Target audience is required").max(300),
  tone: z.string().trim().min(2, "Preferred tone is required").max(60),
  platform: z.enum(["FACEBOOK", "INSTAGRAM"]),
  keywords: z.string().trim().max(300).optional().default(""),
  campaignObjective: z.string().trim().max(200).optional().default("")
});

export const createPostSchema = z
  .object({
    businessId: z.string().min(1).optional(),
    socialAccountId: z.string().min(1).optional().nullable(),
    title: z.string().trim().min(3, "Post title is required").max(140),
    platform: z.enum(["FACEBOOK", "INSTAGRAM"]),
    topic: z.string().trim().min(2, "Topic is required").max(300),
    tone: z.string().trim().min(2, "Tone is required").max(60),
    caption: z.string().trim().min(10, "Caption must be at least 10 characters").max(5000),
    hashtags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    cta: z.string().trim().min(2, "Call-to-action is required").max(300),
    suggestedPostingTime: z.string().trim().max(120).optional().nullable(),
    targetAudience: z.string().trim().max(300).optional().nullable(),
    keywords: z.string().trim().max(300).optional().nullable(),
    campaignObjective: z.string().trim().max(200).optional().nullable(),
    aiGenerated: z.boolean().optional().default(false),
    aiModel: z.string().max(80).optional().nullable(),
    submitForApproval: z.boolean().optional().default(false)
  })
  .superRefine((data, ctx) => {
    if (data.platform === "INSTAGRAM" && data.caption.length > 2200) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["caption"],
        message: "Instagram captions cannot exceed 2,200 characters"
      });
    }
  });

export const updatePostSchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    platform: z.enum(["FACEBOOK", "INSTAGRAM"]).optional(),
    socialAccountId: z.string().min(1).optional().nullable(),
    topic: z.string().trim().min(2).max(300).optional(),
    tone: z.string().trim().min(2).max(60).optional(),
    caption: z.string().trim().min(10, "Caption must be at least 10 characters").max(5000).optional(),
    hashtags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    cta: z.string().trim().min(2, "Call-to-action is required").max(300).optional(),
    suggestedPostingTime: z.string().trim().max(120).optional().nullable(),
    changeSummary: z.string().trim().max(240).optional()
  })
  .superRefine((data, ctx) => {
    if (data.platform === "INSTAGRAM" && data.caption && data.caption.length > 2200) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["caption"],
        message: "Instagram captions cannot exceed 2,200 characters"
      });
    }
  });

export const rejectPostSchema = z.object({
  reason: z.string().trim().min(5, "Please provide a clear rejection reason (at least 5 characters)").max(500)
});

export const approvePostSchema = z.object({
  notes: z.string().trim().max(500).optional()
});

export const schedulePostSchema = z.object({
  scheduledFor: z
    .string()
    .datetime({ message: "Scheduled time must be a valid ISO-8601 date/time" })
    .refine((val) => new Date(val).getTime() > Date.now() + 10_000, {
      message: "Scheduled publishing time must be in the future"
    }),
  socialAccountId: z.string().min(1).optional().nullable(),
  idempotencyKey: z.string().min(8).max(128).optional()
});

export const publishNowSchema = z.object({
  socialAccountId: z.string().min(1).optional().nullable(),
  idempotencyKey: z.string().min(8).max(128).optional()
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  timezone: z.string().trim().min(2).max(64).default("UTC"),
  currentPassword: z.string().optional(),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/[0-9]/, "Password must include at least one number")
    .optional()
});
