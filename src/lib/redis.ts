import IORedis from "ioredis";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

const globalForRedis = globalThis as unknown as {
  redisConnection: IORedis | undefined;
};

export function createRedisConnection(label = "default"): IORedis {
  const { REDIS_URL } = getEnv();
  const client = new IORedis(REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy(times) {
      return Math.min(times * 250, 5000);
    }
  });

  client.on("error", (err) => {
    logger.warn(`Redis connection error (${label})`, { message: err.message });
  });

  return client;
}

export function getRedisConnection(): IORedis {
  if (!globalForRedis.redisConnection) {
    globalForRedis.redisConnection = createRedisConnection("shared");
  }
  return globalForRedis.redisConnection;
}
