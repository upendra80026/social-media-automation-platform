import { NextResponse } from "next/server";
import { PostStatus, PublishStatus, SocialPlatform, Prisma } from "@prisma/client";
import { requireBusinessOwnership, requireUser } from "@/lib/auth";
import { createPostSchema } from "@/lib/validators";
import { AppError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { detectUnsupportedClaims, sanitizeHashtags, sanitizeText } from "@/lib/sanitize";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as PostStatus | null;
    const publishStatus = searchParams.get("publishStatus") as PublishStatus | null;
    const platform = searchParams.get("platform") as SocialPlatform | null;
    const search = searchParams.get("q")?.trim();

    const where: Prisma.PostWhereInput = {
      business: { userId: user.id }
    };

    if (status && Object.values(PostStatus).includes(status)) {
      where.status = status;
    }
    if (publishStatus && Object.values(PublishStatus).includes(publishStatus)) {
      where.publishStatus = publishStatus;
    }
    if (platform && Object.values(SocialPlatform).includes(platform)) {
      where.platform = platform;
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { caption: { contains: search, mode: "insensitive" } },
        { topic: { contains: search, mode: "insensitive" } }
      ];
    }

    const posts = await prisma.post.findMany({
      where,
      include: {
        business: { select: { id: true, name: true, industry: true } },
        socialAccount: { select: { id: true, accountName: true, accountHandle: true, providerType: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        publishingJobs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            attempts: { orderBy: { attemptNumber: "desc" }, take: 3 }
          }
        }
      },
      orderBy: { updatedAt: "desc" }
    });

    return NextResponse.json({ posts });
  } catch (err) {
    return handleApiError(err, "/api/posts");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const data = createPostSchema.parse(body);

    const businessId = data.businessId || user.businesses[0]?.id;
    if (!businessId) {
      throw new AppError("No business workspace found for this user.", 400);
    }

    const business = await requireBusinessOwnership(businessId, user.id);
    if (!business) throw new NotFoundError("Business not found.");

    const cleanCaption = sanitizeText(data.caption);
    const cleanCta = sanitizeText(data.cta);
    const cleanHashtags = sanitizeHashtags(data.hashtags);
    const cleanTitle = sanitizeText(data.title);

    const businessContext = `${business.name} ${business.description} ${data.keywords ?? ""} ${data.campaignObjective ?? ""}`;
    const claimWarnings = detectUnsupportedClaims(`${cleanCaption} ${cleanCta}`, businessContext);

    let resolvedAccountId: string | null = data.socialAccountId ?? null;
    if (!resolvedAccountId) {
      const defaultAcc = await prisma.socialAccount.findFirst({
        where: { businessId: business.id, platform: data.platform, isConnected: true }
      });
      resolvedAccountId = defaultAcc?.id ?? null;
    }

    const initialStatus: PostStatus = data.submitForApproval ? "PENDING_APPROVAL" : "DRAFT";

    const createdPost = await prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          businessId: business.id,
          authorId: user.id,
          socialAccountId: resolvedAccountId,
          title: cleanTitle,
          platform: data.platform,
          topic: sanitizeText(data.topic),
          tone: sanitizeText(data.tone),
          caption: cleanCaption,
          hashtags: cleanHashtags,
          cta: cleanCta,
          suggestedPostingTime: data.suggestedPostingTime ? sanitizeText(data.suggestedPostingTime) : null,
          targetAudience: data.targetAudience ? sanitizeText(data.targetAudience) : null,
          keywords: data.keywords ? sanitizeText(data.keywords) : null,
          campaignObjective: data.campaignObjective ? sanitizeText(data.campaignObjective) : null,
          status: initialStatus,
          publishStatus: "IDLE",
          currentVersion: 1,
          aiGenerated: data.aiGenerated,
          aiModel: data.aiModel ?? null
        }
      });

      await tx.postVersion.create({
        data: {
          postId: post.id,
          versionNumber: 1,
          caption: cleanCaption,
          hashtags: cleanHashtags,
          cta: cleanCta,
          suggestedPostingTime: post.suggestedPostingTime,
          editedById: user.id,
          changeSummary: data.aiGenerated ? "Initial AI-generated draft" : "Initial manual draft"
        }
      });

      if (data.submitForApproval) {
        await tx.approval.create({
          data: {
            postId: post.id,
            versionNumber: 1,
            reviewerId: user.id,
            decision: "SUBMITTED",
            reason: "Submitted for editorial approval upon creation"
          }
        });
      }

      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: business.id,
          postId: post.id,
          action: data.submitForApproval ? "POST_CREATED_AND_SUBMITTED" : "POST_DRAFT_CREATED",
          entityType: "Post",
          entityId: post.id,
          metadata: { platform: post.platform, aiGenerated: post.aiGenerated }
        }
      });

      return post;
    });

    return NextResponse.json({ post: createdPost, claimWarnings }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "/api/posts");
  }
}
