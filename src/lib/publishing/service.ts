import crypto from "crypto";
import { Prisma, ProviderType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getEnv } from "@/lib/env";
import { ConflictError, ForbiddenError, NotFoundError, AppError } from "@/lib/errors";
import { enqueuePublishingJob, cancelQueuedBullmqJob } from "@/lib/queue";
import { MockPublishingProvider } from "@/lib/publishing/mock-provider";
import { MetaPublishingProvider } from "@/lib/publishing/meta-provider";
import { PublishingProvider, TransientPublishError } from "@/lib/publishing/types";
import { logger } from "@/lib/logger";

export function getPublishingProvider(providerType?: ProviderType): PublishingProvider {
  const configured = providerType ?? (getEnv().PUBLISHING_PROVIDER === "meta" ? "META" : "MOCK");
  if (configured === "META") {
    return new MetaPublishingProvider();
  }
  return new MockPublishingProvider();
}

export function buildIdempotencyKey(postId: string, versionNumber: number, scheduledFor?: Date | null): string {
  const scope = scheduledFor ? scheduledFor.toISOString() : "immediate";
  const raw = `${postId}:v${versionNumber}:${scope}`;
  return `idem_${crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24)}`;
}

export interface QueueOrScheduleParams {
  postId: string;
  userId: string;
  socialAccountId?: string | null;
  scheduledFor?: Date | null;
  idempotencyKey?: string;
}

/**
 * Enforces the critical rule: ONLY APPROVED posts can ever be queued or scheduled.
 * Uses a DB transaction + unique idempotency key to guarantee no duplicate publishing jobs.
 */
export async function queuePostForPublishing(params: QueueOrScheduleParams) {
  const { postId, userId, socialAccountId, scheduledFor } = params;

  const result = await prisma.$transaction(async (tx) => {
    const post = await tx.post.findUnique({
      where: { id: postId },
      include: {
        business: true,
        socialAccount: true
      }
    });

    if (!post) {
      throw new NotFoundError("Post not found.");
    }

    if (post.business.userId !== userId && post.authorId !== userId) {
      throw new ForbiddenError("You do not have permission to publish this post.");
    }

    // CRITICAL BACKEND RULE: Unapproved posts can NEVER be published or scheduled
    if (post.status !== "APPROVED") {
      throw new ConflictError(
        `Post cannot be published or scheduled because its approval status is "${post.status}". Explicit approval is required first.`
      );
    }

    if (post.publishStatus === "PUBLISHED") {
      throw new ConflictError("This post has already been published.");
    }

    const activeExistingJob = await tx.publishingJob.findFirst({
      where: {
        postId: post.id,
        status: { in: ["QUEUED", "SCHEDULED", "PROCESSING"] }
      }
    });

    if (activeExistingJob) {
      return { job: activeExistingJob, alreadyEnqueued: true, post };
    }

    const effectiveKey =
      params.idempotencyKey || buildIdempotencyKey(post.id, post.currentVersion, scheduledFor);

    const existingByIdempotency = await tx.publishingJob.findUnique({
      where: { idempotencyKey: effectiveKey }
    });

    if (existingByIdempotency) {
      return { job: existingByIdempotency, alreadyEnqueued: true, post };
    }

    let resolvedAccount = post.socialAccount;
    if (socialAccountId) {
      const account = await tx.socialAccount.findFirst({
        where: {
          id: socialAccountId,
          businessId: post.businessId,
          platform: post.platform
        }
      });
      if (!account) {
        throw new AppError("Selected social account does not match this business or platform.", 400);
      }
      resolvedAccount = account;
    } else if (!resolvedAccount) {
      resolvedAccount = await tx.socialAccount.findFirst({
        where: {
          businessId: post.businessId,
          platform: post.platform,
          isConnected: true
        }
      });
    }

    const provider: ProviderType =
      resolvedAccount?.providerType ?? (getEnv().PUBLISHING_PROVIDER === "meta" ? "META" : "MOCK");
    const isScheduled = Boolean(scheduledFor && scheduledFor.getTime() > Date.now());
    const targetJobStatus = isScheduled ? "SCHEDULED" : "QUEUED";

    const job = await tx.publishingJob.create({
      data: {
        postId: post.id,
        businessId: post.businessId,
        socialAccountId: resolvedAccount?.id ?? null,
        idempotencyKey: effectiveKey,
        platform: post.platform,
        provider,
        status: targetJobStatus,
        scheduledFor: scheduledFor ?? null,
        maxAttempts: 4
      }
    });

    await tx.post.update({
      where: { id: post.id },
      data: {
        socialAccountId: resolvedAccount?.id ?? post.socialAccountId,
        publishStatus: targetJobStatus,
        scheduledFor: scheduledFor ?? null
      }
    });

    await tx.activityLog.create({
      data: {
        userId,
        businessId: post.businessId,
        postId: post.id,
        action: isScheduled ? "POST_SCHEDULED" : "POST_QUEUED_FOR_PUBLISH",
        entityType: "PublishingJob",
        entityId: job.id,
        metadata: {
          platform: post.platform,
          provider,
          idempotencyKey: effectiveKey,
          scheduledFor: scheduledFor?.toISOString() ?? null
        }
      }
    });

    return { job, alreadyEnqueued: false, post };
  });

  if (!result.alreadyEnqueued) {
    try {
      const bullmqJobId = await enqueuePublishingJob(
        {
          publishingJobId: result.job.id,
          postId: result.post.id,
          businessId: result.post.businessId,
          idempotencyKey: result.job.idempotencyKey
        },
        scheduledFor
      );

      await prisma.publishingJob.update({
        where: { id: result.job.id },
        data: { bullmqJobId }
      });

      result.job.bullmqJobId = bullmqJobId;
    } catch (err) {
      logger.error("Failed to enqueue job into Redis/BullMQ", {
        publishingJobId: result.job.id,
        error: err instanceof Error ? err.message : String(err)
      });

      await prisma.$transaction([
        prisma.publishingJob.update({
          where: { id: result.job.id },
          data: {
            status: "FAILED",
            lastError: "Redis/BullMQ queue is currently unavailable. Please retry once Redis is running."
          }
        }),
        prisma.post.update({
          where: { id: result.post.id },
          data: { publishStatus: "FAILED" }
        })
      ]);

      throw new AppError(
        "Job record created, but background queue (Redis) is unreachable. Start Redis/worker and retry the job.",
        503,
        "QUEUE_UNAVAILABLE",
        { publishingJobId: result.job.id }
      );
    }
  }

  return result;
}

/**
 * Cancels any pending/scheduled jobs for a post (e.g., when edited after approval).
 */
export async function cancelOpenJobsForPost(tx: Prisma.TransactionClient, postId: string) {
  const openJobs = await tx.publishingJob.findMany({
    where: {
      postId,
      status: { in: ["QUEUED", "SCHEDULED"] }
    }
  });

  if (openJobs.length === 0) return;

  await tx.publishingJob.updateMany({
    where: {
      id: { in: openJobs.map((j) => j.id) }
    },
    data: {
      status: "CANCELLED",
      lastError: "Cancelled because post content was edited or approval was invalidated."
    }
  });

  for (const j of openJobs) {
    await cancelQueuedBullmqJob(j.bullmqJobId);
  }
}

/**
 * Executed by the BullMQ Worker (and testable directly in unit/integration tests).
 * Strictly idempotent and verifies post approval status inside a transaction.
 */
export async function executePublishingJob(
  publishingJobId: string,
  attemptNumber: number,
  maxAttempts = 4
) {
  const startedAt = new Date();

  const job = await prisma.publishingJob.findUnique({
    where: { id: publishingJobId },
    include: {
      post: true,
      socialAccount: true
    }
  });

  if (!job) {
    logger.warn("PublishingJob not found during execution", { publishingJobId });
    return { skipped: true, reason: "JOB_NOT_FOUND" };
  }

  // Idempotency guard: never re-publish already published or cancelled jobs
  if (job.status === "PUBLISHED") {
    logger.info("Idempotency guard prevented duplicate publishing", {
      publishingJobId,
      externalPostId: job.externalPostId
    });
    return { skipped: true, reason: "ALREADY_PUBLISHED", externalPostId: job.externalPostId };
  }

  if (job.status === "CANCELLED") {
    return { skipped: true, reason: "JOB_CANCELLED" };
  }

  // CRITICAL BACKEND GUARD: Post must STILL be explicitly APPROVED at publish time
  if (job.post.status !== "APPROVED") {
    const reason = `Publishing blocked: Post approval status is "${job.post.status}" (must be APPROVED).`;
    await prisma.$transaction([
      prisma.publishingJob.update({
        where: { id: job.id },
        data: {
          status: "CANCELLED",
          lastError: reason
        }
      }),
      prisma.post.update({
        where: { id: job.postId },
        data: {
          publishStatus: "IDLE"
        }
      }),
      prisma.activityLog.create({
        data: {
          businessId: job.businessId,
          postId: job.postId,
          action: "PUBLISH_BLOCKED_UNAPPROVED",
          entityType: "PublishingJob",
          entityId: job.id,
          metadata: { postStatus: job.post.status }
        }
      })
    ]);
    return { skipped: true, reason: "POST_NOT_APPROVED" };
  }

  // Also ensure no OTHER job already published this post (post-level duplicate guard)
  if (job.post.publishStatus === "PUBLISHED") {
    await prisma.publishingJob.update({
      where: { id: job.id },
      data: { status: "CANCELLED", lastError: "Duplicate blocked: Post already published." }
    });
    return { skipped: true, reason: "POST_ALREADY_PUBLISHED" };
  }

  const requestPayload = {
    postId: job.postId,
    platform: job.platform,
    idempotencyKey: job.idempotencyKey,
    captionPreview: job.post.caption.slice(0, 120),
    attemptNumber
  };

  await prisma.$transaction([
    prisma.publishingJob.update({
      where: { id: job.id },
      data: {
        status: "PROCESSING",
        attemptsMade: attemptNumber
      }
    }),
    prisma.post.update({
      where: { id: job.postId },
      data: { publishStatus: "PROCESSING" }
    }),
    prisma.publishingAttempt.upsert({
      where: {
        publishingJobId_attemptNumber: {
          publishingJobId: job.id,
          attemptNumber
        }
      },
      update: {
        status: "STARTED",
        provider: job.provider,
        requestPayload,
        startedAt
      },
      create: {
        publishingJobId: job.id,
        attemptNumber,
        status: "STARTED",
        provider: job.provider,
        requestPayload,
        startedAt
      }
    })
  ]);

  const provider = getPublishingProvider(job.provider);

  try {
    const result = await provider.publish({
      publishingJobId: job.id,
      postId: job.postId,
      platform: job.platform,
      caption: job.post.caption,
      hashtags: job.post.hashtags,
      cta: job.post.cta,
      accountHandle: job.socialAccount?.accountHandle,
      externalAccountId: job.socialAccount?.externalAccountId,
      idempotencyKey: job.idempotencyKey
    });

    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();

    await prisma.$transaction([
      prisma.publishingAttempt.update({
        where: {
          publishingJobId_attemptNumber: {
            publishingJobId: job.id,
            attemptNumber
          }
        },
        data: {
          status: "SUCCEEDED",
          responsePayload: result.rawResponse as Prisma.InputJsonValue,
          durationMs,
          finishedAt
        }
      }),
      prisma.publishingJob.update({
        where: { id: job.id },
        data: {
          status: "PUBLISHED",
          externalPostId: result.externalPostId,
          simulatedResponse: result.rawResponse as Prisma.InputJsonValue,
          lastError: null,
          completedAt: finishedAt
        }
      }),
      prisma.post.update({
        where: { id: job.postId },
        data: {
          publishStatus: "PUBLISHED",
          publishedAt: finishedAt
        }
      }),
      prisma.activityLog.create({
        data: {
          businessId: job.businessId,
          postId: job.postId,
          action: result.isSimulation ? "POST_PUBLISHED_SIMULATED" : "POST_PUBLISHED",
          entityType: "PublishingJob",
          entityId: job.id,
          metadata: {
            platform: job.platform,
            provider: result.provider,
            isSimulation: result.isSimulation,
            externalPostId: result.externalPostId,
            attemptNumber
          }
        }
      })
    ]);

    return { skipped: false, result };
  } catch (err) {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const errorMessage = err instanceof Error ? err.message : String(err);
    const isFinalAttempt = attemptNumber >= maxAttempts || !(err instanceof TransientPublishError);

    await prisma.$transaction([
      prisma.publishingAttempt.update({
        where: {
          publishingJobId_attemptNumber: {
            publishingJobId: job.id,
            attemptNumber
          }
        },
        data: {
          status: "FAILED",
          errorMessage,
          durationMs,
          finishedAt
        }
      }),
      prisma.publishingJob.update({
        where: { id: job.id },
        data: {
          status: isFinalAttempt ? "FAILED" : "QUEUED",
          lastError: errorMessage
        }
      }),
      prisma.post.update({
        where: { id: job.postId },
        data: {
          publishStatus: isFinalAttempt ? "FAILED" : "QUEUED"
        }
      }),
      ...(isFinalAttempt
        ? [
            prisma.activityLog.create({
              data: {
                businessId: job.businessId,
                postId: job.postId,
                action: "POST_PUBLISH_FAILED",
                entityType: "PublishingJob",
                entityId: job.id,
                metadata: {
                  platform: job.platform,
                  errorMessage,
                  attemptNumber
                }
              }
            })
          ]
        : [])
    ]);

    throw err;
  }
}
