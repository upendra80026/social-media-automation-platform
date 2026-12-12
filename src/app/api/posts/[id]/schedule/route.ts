import { NextResponse } from "next/server";
import { requirePostOwnership, requireUser } from "@/lib/auth";
import { schedulePostSchema } from "@/lib/validators";
import { ConflictError, handleApiError, NotFoundError } from "@/lib/errors";
import { cancelOpenJobsForPost, queuePostForPublishing } from "@/lib/publishing/service";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await request.json();
    const data = schedulePostSchema.parse(body);

    const scheduledDate = new Date(data.scheduledFor);
    const result = await queuePostForPublishing({
      postId: id,
      userId: user.id,
      socialAccountId: data.socialAccountId,
      scheduledFor: scheduledDate,
      idempotencyKey: data.idempotencyKey
    });

    return NextResponse.json(
      {
        scheduled: true,
        alreadyEnqueued: result.alreadyEnqueued,
        jobId: result.job.id,
        bullmqJobId: result.job.bullmqJobId,
        idempotencyKey: result.job.idempotencyKey,
        scheduledFor: scheduledDate.toISOString(),
        status: result.job.status,
        provider: result.job.provider
      },
      { status: 202 }
    );
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]/schedule");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const post = await requirePostOwnership(id, user.id);
    if (!post) throw new NotFoundError("Post not found.");

    if (post.publishStatus === "PUBLISHED") {
      throw new ConflictError("Cannot unschedule a post that has already been published.");
    }

    await prisma.$transaction(async (tx) => {
      await cancelOpenJobsForPost(tx, post.id);
      await tx.post.update({
        where: { id: post.id },
        data: {
          publishStatus: "IDLE",
          scheduledFor: null
        }
      });
      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: post.businessId,
          postId: post.id,
          action: "POST_UNSCHEDULED",
          entityType: "Post",
          entityId: post.id
        }
      });
    });

    return NextResponse.json({ unscheduled: true });
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]/schedule");
  }
}
