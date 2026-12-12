import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getQueueHealthMetrics } from "@/lib/queue";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbHealthy = false;
  let dbError: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database unreachable";
  }

  const queue = await getQueueHealthMetrics();
  const status = dbHealthy && queue.connected ? "ok" : "degraded";

  return NextResponse.json(
    {
      status,
      timestamp: new Date().toISOString(),
      services: {
        database: { connected: dbHealthy, ...(dbError ? { error: dbError } : {}) },
        redisQueue: queue
      }
    },
    { status: dbHealthy ? 200 : 503 }
  );
}
