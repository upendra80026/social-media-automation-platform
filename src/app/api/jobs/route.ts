import { NextResponse } from "next/server";
import { JobStatus, Prisma, SocialPlatform } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { getQueueHealthMetrics } from "@/lib/queue";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as JobStatus | null;
    const platform = searchParams.get("platform") as SocialPlatform | null;
    const postId = searchParams.get("postId");

    const where: Prisma.PublishingJobWhereInput = {
      business: { userId: user.id }
    };

    if (status && Object.values(JobStatus).includes(status)) {
      where.status = status;
    }
    if (platform && Object.values(SocialPlatform).includes(platform)) {
      where.platform = platform;
    }
    if (postId) {
      where.postId = postId;
    }

    const [jobs, queueHealth] = await Promise.all([
      prisma.publishingJob.findMany({
        where,
        include: {
          post: {
            select: {
              id: true,
              title: true,
              caption: true,
              status: true,
              publishStatus: true,
              platform: true
            }
          },
          socialAccount: {
            select: {
              id: true,
              accountName: true,
              accountHandle: true,
              providerType: true
            }
          },
          attempts: {
            orderBy: { attemptNumber: "desc" }
          }
        },
        orderBy: { updatedAt: "desc" }
      }),
      getQueueHealthMetrics()
    ]);

    return NextResponse.json({ jobs, queueHealth });
  } catch (err) {
    return handleApiError(err, "/api/jobs");
  }
}
