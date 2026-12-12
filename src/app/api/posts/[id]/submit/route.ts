import { NextResponse } from "next/server";
import { requirePostOwnership, requireUser } from "@/lib/auth";
import { ConflictError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const post = await requirePostOwnership(id, user.id);
    if (!post) throw new NotFoundError("Post not found.");

    if (post.status === "APPROVED") {
      throw new ConflictError("Post is already approved.");
    }
    if (post.publishStatus === "PUBLISHED") {
      throw new ConflictError("Post is already published.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.post.update({
        where: { id: post.id },
        data: {
          status: "PENDING_APPROVAL",
          rejectionReason: null,
          rejectedAt: null
        }
      });

      await tx.approval.create({
        data: {
          postId: post.id,
          versionNumber: post.currentVersion,
          reviewerId: user.id,
          decision: "SUBMITTED",
          reason: "Submitted for editorial review"
        }
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: post.businessId,
          postId: post.id,
          action: "POST_SUBMITTED_FOR_APPROVAL",
          entityType: "Post",
          entityId: post.id,
          metadata: { versionNumber: post.currentVersion }
        }
      });

      return saved;
    });

    return NextResponse.json({ post: updated });
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]/submit");
  }
}
