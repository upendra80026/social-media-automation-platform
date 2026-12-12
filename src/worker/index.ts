import "dotenv/config";
import { Worker, UnrecoverableError } from "bullmq";
import { createRedisConnection } from "../lib/redis";
import { PUBLISHING_QUEUE_NAME, PublishingQueuePayload } from "../lib/queue";
import { executePublishingJob } from "../lib/publishing/service";
import { TransientPublishError } from "../lib/publishing/types";
import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";

const concurrency = Number(process.env.WORKER_CONCURRENCY || "5");
const connection = createRedisConnection("worker");

const worker = new Worker<PublishingQueuePayload>(
  PUBLISHING_QUEUE_NAME,
  async (job) => {
    const attemptNumber = job.attemptsMade + 1;
    const maxAttempts = job.opts.attempts ?? 4;

    logger.info("Worker picked up publishing job", {
      bullmqJobId: job.id,
      publishingJobId: job.data.publishingJobId,
      postId: job.data.postId,
      attemptNumber,
      maxAttempts
    });

    try {
      const outcome = await executePublishingJob(
        job.data.publishingJobId,
        attemptNumber,
        maxAttempts
      );
      return outcome;
    } catch (err) {
      if (err instanceof TransientPublishError) {
        logger.warn("Transient publishing error; BullMQ will retry with exponential backoff", {
          publishingJobId: job.data.publishingJobId,
          attemptNumber,
          error: err.message
        });
        throw err;
      }

      logger.error("Non-transient publishing error; marking unrecoverable", {
        publishingJobId: job.data.publishingJobId,
        error: err instanceof Error ? err.message : String(err)
      });
      throw new UnrecoverableError(err instanceof Error ? err.message : String(err));
    }
  },
  {
    connection,
    concurrency
  }
);

worker.on("completed", (job) => {
  logger.info("BullMQ job completed", {
    bullmqJobId: job.id,
    publishingJobId: job.data.publishingJobId
  });
});

worker.on("failed", (job, err) => {
  logger.error("BullMQ job failed", {
    bullmqJobId: job?.id,
    publishingJobId: job?.data?.publishingJobId,
    attemptsMade: job?.attemptsMade,
    error: err.message
  });
});

worker.on("error", (err) => {
  logger.error("BullMQ worker runtime error", { error: err.message });
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received ${signal}; gracefully shutting down SocialPilot AI worker...`);
  try {
    await worker.close();
    await connection.quit();
    await prisma.$disconnect();
    logger.info("Worker shutdown complete.");
    process.exit(0);
  } catch (err) {
    logger.error("Error during worker shutdown", {
      error: err instanceof Error ? err.message : String(err)
    });
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

logger.info("SocialPilot AI BullMQ worker started", {
  queue: PUBLISHING_QUEUE_NAME,
  concurrency
});
