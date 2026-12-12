import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError, ConflictError, ForbiddenError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { enqueuePublishingJob } from "@/lib/queue";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const failedJob = await prisma.publishingJob.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, userId: true } },
        post: true
      }
    });

    if (!failedJob) throw new NotFoundError("Publishing job not found.");
    if (failedJob.business.userId !== user.id) {
      throw new ForbiddenError("You do not have permission to retry this job.");
    }

    if (failedJob.status !== "FAILED") {
      throw new ConflictError(`Only FAILED jobs can be retried. Current status: ${failedJob.status}.`);
    }

    // CRITICAL GUARD: Verify post is still APPROVED before retrying
    if (failedJob.post.status !== "APPROVED") {
      throw new ConflictError(
        `Cannot retry publishing because the post status is "${failedJob.post.status}". Re-approve the post first.`
      );
    }

    if (failedJob.post.publishStatus === "PUBLISHED") {
      throw new ConflictError("This post has already been published.");
    }

    const newIdempotencyKey = `idem_retry_${crypto.randomBytes(12).toString("hex")}`;

    const retryJob = await prisma.$transaction(async (tx) => {
      const created = await tx.publishingJob.create({
        data: {
          postId: failedJob.postId,
          businessId: failedJob.businessId,
          socialAccountId: failedJob.socialAccountId,
          idempotencyKey: newIdempotencyKey,
          platform: failedJob.platform,
          provider: failedJob.provider,
          status: "QUEUED",
          maxAttempts: 4
        }
      });

      await tx.post.update({
        where: { id: failedJob.postId },
        data: { publishStatus: "QUEUED" }
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: failedJob.businessId,
          postId: failedJob.postId,
          action: "PUBLISHING_JOB_RETRIED",
          entityType: "PublishingJob",
          entityId: created.id,
          metadata: { previousFailedJobId: failedJob.id }
        }
      });

      return created;
    });

    try {
      const bullmqJobId = await enqueuePublishingJob({
        publishingJobId: retryJob.id,
        postId: retryJob.postId,
        businessId: retryJob.businessId,
        idempotencyKey: retryJob.idempotencyKey
      });

      await prisma.publishingJob.update({
        where: { id: retryJob.id },
        data: { bullmqJobId }
      });

      return NextResponse.json(
        {
          queued: true,
          jobId: retryJob.id,
          bullmqJobId,
          status: "QUEUED"
        },
        { status: 202 }
      );
    } catch {
      await prisma.$transaction([
        prisma.publishingJob.update({
          where: { id: retryJob.id },
          data: {
            status: "FAILED",
            lastError: "Redis/BullMQ queue is currently unavailable."
          }
        }),
        prisma.post.update({
          where: { id: retryJob.postId },
          data: { publishStatus: "FAILED" }
        })
      ]);
      throw new AppError("Redis queue is unreachable. Start Redis and retry.", 503, "QUEUE_UNAVAILABLE");
    }
  } catch (err) {
    return handleApiError(err, "/api/jobs/[id]/retry");
  }
}
