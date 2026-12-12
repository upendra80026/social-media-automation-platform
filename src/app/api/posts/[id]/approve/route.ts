import { NextResponse } from "next/server";
import { requirePostOwnership, requireUser } from "@/lib/auth";
import { approvePostSchema } from "@/lib/validators";
import { ConflictError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const post = await requirePostOwnership(id, user.id);
    if (!post) throw new NotFoundError("Post not found.");

    if (post.publishStatus === "PUBLISHED") {
      throw new ConflictError("Post is already published.");
    }

    const body = await request.json().catch(() => ({}));
    const data = approvePostSchema.parse(body);

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.post.update({
        where: { id: post.id },
        data: {
          status: "APPROVED",
          approvedAt: now,
          approvedById: user.id,
          rejectedAt: null,
          rejectionReason: null
        }
      });

      await tx.approval.create({
        data: {
          postId: post.id,
          versionNumber: post.currentVersion,
          reviewerId: user.id,
          decision: "APPROVED",
          reason: data.notes ? sanitizeText(data.notes) : "Approved for publishing"
        }
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: post.businessId,
          postId: post.id,
          action: "POST_APPROVED",
          entityType: "Post",
          entityId: post.id,
          metadata: { versionNumber: post.currentVersion }
        }
      });

      return saved;
    });

    return NextResponse.json({ post: updated });
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]/approve");
  }
}
