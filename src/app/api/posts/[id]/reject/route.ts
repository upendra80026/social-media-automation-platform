import { NextResponse } from "next/server";
import { requirePostOwnership, requireUser } from "@/lib/auth";
import { rejectPostSchema } from "@/lib/validators";
import { ConflictError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { cancelOpenJobsForPost } from "@/lib/publishing/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const post = await requirePostOwnership(id, user.id);
    if (!post) throw new NotFoundError("Post not found.");

    if (post.publishStatus === "PUBLISHED") {
      throw new ConflictError("Cannot reject a post that has already been published.");
    }

    const body = await request.json();
    const data = rejectPostSchema.parse(body);
    const cleanReason = sanitizeText(data.reason);

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      await cancelOpenJobsForPost(tx, post.id);

      const saved = await tx.post.update({
        where: { id: post.id },
        data: {
          status: "REJECTED",
          rejectedAt: now,
          rejectionReason: cleanReason,
          approvedAt: null,
          approvedById: null,
          publishStatus: "IDLE",
          scheduledFor: null
        }
      });

      await tx.approval.create({
        data: {
          postId: post.id,
          versionNumber: post.currentVersion,
          reviewerId: user.id,
          decision: "REJECTED",
          reason: cleanReason
        }
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: post.businessId,
          postId: post.id,
          action: "POST_REJECTED",
          entityType: "Post",
          entityId: post.id,
          metadata: { versionNumber: post.currentVersion, reason: cleanReason }
        }
      });

      return saved;
    });

    return NextResponse.json({ post: updated });
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]/reject");
  }
}
