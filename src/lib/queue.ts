import { Queue } from "bullmq";
import { getRedisConnection } from "@/lib/redis";
import { logger } from "@/lib/logger";

export const PUBLISHING_QUEUE_NAME = "socialpilot-publishing";

export interface PublishingQueuePayload {
  publishingJobId: string;
  postId: string;
  businessId: string;
  idempotencyKey: string;
}

const globalForQueue = globalThis as unknown as {
  publishingQueue: Queue<PublishingQueuePayload> | undefined;
};

export function getPublishingQueue(): Queue<PublishingQueuePayload> {
  if (!globalForQueue.publishingQueue) {
    globalForQueue.publishingQueue = new Queue<PublishingQueuePayload>(PUBLISHING_QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 4,
        backoff: {
          type: "exponential",
          delay: 3000
        },
        removeOnComplete: {
          count: 500,
          age: 60 * 60 * 24 * 7
        },
        removeOnFail: {
          count: 500,
          age: 60 * 60 * 24 * 30
        }
      }
    });
  }
  return globalForQueue.publishingQueue;
}

export async function enqueuePublishingJob(
  payload: PublishingQueuePayload,
  scheduledFor?: Date | null
): Promise<string> {
  const queue = getPublishingQueue();
  const delayMs = scheduledFor ? Math.max(0, scheduledFor.getTime() - Date.now()) : 0;

  const job = await queue.add("publish-post", payload, {
    jobId: `pub_${payload.publishingJobId}`,
    delay: delayMs
  });

  logger.info("Enqueued publishing job", {
    bullmqJobId: job.id,
    publishingJobId: payload.publishingJobId,
    postId: payload.postId,
    delayMs
  });

  return String(job.id ?? `pub_${payload.publishingJobId}`);
}

export async function cancelQueuedBullmqJob(bullmqJobId: string | null | undefined): Promise<void> {
  if (!bullmqJobId) return;
  try {
    const queue = getPublishingQueue();
    const job = await queue.getJob(bullmqJobId);
    if (job) {
      const state = await job.getState();
      if (state === "delayed" || state === "waiting" || state === "prioritized") {
        await job.remove();
        logger.info("Removed cancelled BullMQ job", { bullmqJobId, state });
      }
    }
  } catch (err) {
    logger.warn("Could not remove BullMQ job during cancellation", {
      bullmqJobId,
      error: err instanceof Error ? err.message : String(err)
    });
  }
}

export async function getQueueHealthMetrics() {
  try {
    const queue = getPublishingQueue();
    const counts = await queue.getJobCounts("waiting", "active", "delayed", "completed", "failed");
    return {
      connected: true,
      counts
    };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : "Redis unavailable",
      counts: { waiting: 0, active: 0, delayed: 0, completed: 0, failed: 0 }
    };
  }
}
