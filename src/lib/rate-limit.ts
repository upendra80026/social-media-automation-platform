import { RateLimitError } from "@/lib/errors";

interface BucketEntry {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, BucketEntry>();

export interface RateLimitOptions {
  key: string;
  limit: number;
  windowSeconds: number;
}

export async function enforceRateLimit({ key, limit, windowSeconds }: RateLimitOptions): Promise<void> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  const existing = memoryBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  if (existing.count >= limit) {
    const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    throw new RateLimitError(retryAfter);
  }

  existing.count += 1;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "127.0.0.1";
}
