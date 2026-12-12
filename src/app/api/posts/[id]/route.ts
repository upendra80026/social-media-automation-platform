import { NextResponse } from "next/server";
import { requirePostOwnership, requireUser } from "@/lib/auth";
import { updatePostSchema } from "@/lib/validators";
import { ConflictError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { detectUnsupportedClaims, sanitizeHashtags, sanitizeText } from "@/lib/sanitize";
import { cancelOpenJobsForPost } from "@/lib/publishing/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const owned = await requirePostOwnership(id, user.id);
    if (!owned) throw new NotFoundError("Post not found.");

    const post = await prisma.post.findUnique({
      where: { id },
      include: {
        business: true,
        author: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        socialAccount: true,
        versions: {
          orderBy: { versionNumber: "desc" },
          include: { editedBy: { select: { id: true, name: true, email: true } } }
        },
        approvals: {
          orderBy: { createdAt: "desc" },
          include: { reviewer: { select: { id: true, name: true, email: true } } }
        },
        publishingJobs: {
          orderBy: { createdAt: "desc" },
          include: {
            attempts: { orderBy: { attemptNumber: "asc" } }
          }
        }
      }
    });

    if (!post) throw new NotFoundError("Post not found.");

    const businessContext = `${post.business.name} ${post.business.description} ${post.keywords ?? ""} ${post.campaignObjective ?? ""}`;
    const claimWarnings = detectUnsupportedClaims(`${post.caption} ${post.cta}`, businessContext);

    return NextResponse.json({ post, claimWarnings });
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const existing = await requirePostOwnership(id, user.id);
    if (!existing) throw new NotFoundError("Post not found.");

    if (existing.publishStatus === "PUBLISHED") {
      throw new ConflictError("Published posts cannot be edited. Duplicate or create a new post instead.");
    }

    const body = await request.json();
    const data = updatePostSchema.parse(body);

    const nextPlatform = data.platform ?? existing.platform;
    const nextCaption = data.caption !== undefined ? sanitizeText(data.caption) : existing.caption;
    const nextCta = data.cta !== undefined ? sanitizeText(data.cta) : existing.cta;
    const nextHashtags = data.hashtags !== undefined ? sanitizeHashtags(data.hashtags) : existing.hashtags;
    const nextSuggestedTime =
      data.suggestedPostingTime !== undefined
        ? data.suggestedPostingTime
          ? sanitizeText(data.suggestedPostingTime)
          : null
        : existing.suggestedPostingTime;

    if (nextPlatform === "INSTAGRAM" && nextCaption.length > 2200) {
      throw new ConflictError("Instagram captions cannot exceed 2,200 characters.");
    }

    const contentChanged =
      nextCaption !== existing.caption ||
      nextCta !== existing.cta ||
      JSON.stringify(nextHashtags) !== JSON.stringify(existing.hashtags) ||
      nextPlatform !== existing.platform ||
      (data.title !== undefined && sanitizeText(data.title) !== existing.title);

    const wasApproved = existing.status === "APPROVED";
    const approvalInvalidated = wasApproved && contentChanged;
    const nextStatus =
      existing.status === "DRAFT" && !wasApproved
        ? "DRAFT"
        : contentChanged
          ? "EDITED"
          : existing.status;

    const updated = await prisma.$transaction(async (tx) => {
      const nextVersion = existing.currentVersion + 1;

      if (approvalInvalidated) {
        await cancelOpenJobsForPost(tx, existing.id);
      }

      const saved = await tx.post.update({
        where: { id: existing.id },
        data: {
          title: data.title !== undefined ? sanitizeText(data.title) : existing.title,
          platform: nextPlatform,
          socialAccountId: data.socialAccountId !== undefined ? data.socialAccountId : existing.socialAccountId,
          topic: data.topic !== undefined ? sanitizeText(data.topic) : existing.topic,
          tone: data.tone !== undefined ? sanitizeText(data.tone) : existing.tone,
          caption: nextCaption,
          hashtags: nextHashtags,
          cta: nextCta,
          suggestedPostingTime: nextSuggestedTime,
          currentVersion: nextVersion,
          status: nextStatus,
          ...(approvalInvalidated
            ? {
                approvedAt: null,
                approvedById: null,
                publishStatus: "IDLE",
                scheduledFor: null
              }
            : {})
        }
      });

      await tx.postVersion.create({
        data: {
          postId: existing.id,
          versionNumber: nextVersion,
          caption: nextCaption,
          hashtags: nextHashtags,
          cta: nextCta,
          suggestedPostingTime: nextSuggestedTime,
          editedById: user.id,
          changeSummary: sanitizeText(
            data.changeSummary ||
              (approvalInvalidated
                ? "Edited after approval (approval invalidated)"
                : "Updated post content")
          )
        }
      });

      if (approvalInvalidated) {
        await tx.approval.create({
          data: {
            postId: existing.id,
            versionNumber: nextVersion,
            reviewerId: user.id,
            decision: "INVALIDATED",
            reason: "Post was edited after approval; explicit re-approval is required before publishing."
          }
        });
      }

      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: existing.businessId,
          postId: existing.id,
          action: approvalInvalidated ? "POST_EDITED_APPROVAL_INVALIDATED" : "POST_EDITED",
          entityType: "Post",
          entityId: existing.id,
          metadata: {
            versionNumber: nextVersion,
            previousStatus: existing.status,
            newStatus: nextStatus
          }
        }
      });

      return saved;
    });

    const businessContext = `${existing.business.name} ${existing.business.description} ${existing.keywords ?? ""}`;
    const claimWarnings = detectUnsupportedClaims(`${nextCaption} ${nextCta}`, businessContext);

    return NextResponse.json({
      post: updated,
      approvalInvalidated,
      claimWarnings
    });
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const existing = await requirePostOwnership(id, user.id);
    if (!existing) throw new NotFoundError("Post not found.");

    if (existing.publishStatus === "PUBLISHED" || existing.publishStatus === "PROCESSING") {
      throw new ConflictError("Cannot delete a post that is currently processing or already published.");
    }

    await prisma.$transaction(async (tx) => {
      await cancelOpenJobsForPost(tx, existing.id);
      await tx.post.delete({ where: { id: existing.id } });
      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: existing.businessId,
          action: "POST_DELETED",
          entityType: "Post",
          entityId: existing.id,
          metadata: { title: existing.title }
        }
      });
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]");
  }
}
