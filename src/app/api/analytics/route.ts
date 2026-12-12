import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { getQueueHealthMetrics } from "@/lib/queue";

export async function GET() {
  try {
    const user = await requireUser();
    const businessFilter = { business: { userId: user.id } };

    const [
      totalPosts,
      draftPosts,
      pendingApprovals,
      approvedPosts,
      rejectedPosts,
      editedPosts,
      scheduledPosts,
      publishedPosts,
      failedJobsCount,
      facebookCount,
      instagramCount,
      upcomingScheduled,
      recentFailedJobs,
      recentActivity,
      allPostsForTimeline,
      queueHealth
    ] = await Promise.all([
      prisma.post.count({ where: businessFilter }),
      prisma.post.count({ where: { ...businessFilter, status: "DRAFT" } }),
      prisma.post.count({ where: { ...businessFilter, status: "PENDING_APPROVAL" } }),
      prisma.post.count({ where: { ...businessFilter, status: "APPROVED" } }),
      prisma.post.count({ where: { ...businessFilter, status: "REJECTED" } }),
      prisma.post.count({ where: { ...businessFilter, status: "EDITED" } }),
      prisma.post.count({ where: { ...businessFilter, publishStatus: "SCHEDULED" } }),
      prisma.post.count({ where: { ...businessFilter, publishStatus: "PUBLISHED" } }),
      prisma.publishingJob.count({ where: { ...businessFilter, status: "FAILED" } }),
      prisma.post.count({ where: { ...businessFilter, platform: "FACEBOOK" } }),
      prisma.post.count({ where: { ...businessFilter, platform: "INSTAGRAM" } }),
      prisma.post.findMany({
        where: { ...businessFilter, publishStatus: "SCHEDULED" },
        orderBy: { scheduledFor: "asc" },
        take: 6,
        select: {
          id: true,
          title: true,
          platform: true,
          status: true,
          publishStatus: true,
          scheduledFor: true,
          socialAccount: { select: { accountName: true, accountHandle: true } }
        }
      }),
      prisma.publishingJob.findMany({
        where: { ...businessFilter, status: "FAILED" },
        orderBy: { updatedAt: "desc" },
        take: 6,
        include: {
          post: { select: { id: true, title: true, platform: true, status: true } },
          attempts: { orderBy: { attemptNumber: "desc" }, take: 1 }
        }
      }),
      prisma.activityLog.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 15,
        include: {
          post: { select: { id: true, title: true, platform: true } }
        }
      }),
      prisma.post.findMany({
        where: {
          ...businessFilter,
          createdAt: { gte: new Date(Date.now() - 13 * 24 * 60 * 60 * 1000) }
        },
        select: {
          createdAt: true,
          publishedAt: true,
          publishStatus: true,
          platform: true
        }
      }),
      getQueueHealthMetrics()
    ]);

    // Build 14-day daily chart series
    const daysMap = new Map<string, { date: string; created: number; published: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      daysMap.set(key, { date: label, created: 0, published: 0 });
    }

    for (const p of allPostsForTimeline) {
      const createdKey = p.createdAt.toISOString().slice(0, 10);
      const createdEntry = daysMap.get(createdKey);
      if (createdEntry) createdEntry.created += 1;

      if (p.publishStatus === "PUBLISHED" && p.publishedAt) {
        const pubKey = p.publishedAt.toISOString().slice(0, 10);
        const pubEntry = daysMap.get(pubKey);
        if (pubEntry) pubEntry.published += 1;
      }
    }

    const totalJobs = await prisma.publishingJob.count({ where: businessFilter });
    const succeededJobs = await prisma.publishingJob.count({
      where: { ...businessFilter, status: "PUBLISHED" }
    });
    const publishSuccessRate =
      succeededJobs + failedJobsCount > 0
        ? Math.round((succeededJobs / (succeededJobs + failedJobsCount)) * 100)
        : 100;

    return NextResponse.json({
      stats: {
        totalPosts,
        draftPosts,
        pendingApprovals,
        approvedPosts,
        rejectedPosts,
        editedPosts,
        scheduledPosts,
        publishedPosts,
        failedJobs: failedJobsCount,
        totalJobs,
        publishSuccessRate
      },
      platformDistribution: [
        { platform: "Facebook", count: facebookCount },
        { platform: "Instagram", count: instagramCount }
      ],
      approvalBreakdown: [
        { status: "Draft", count: draftPosts },
        { status: "Pending", count: pendingApprovals },
        { status: "Approved", count: approvedPosts },
        { status: "Edited", count: editedPosts },
        { status: "Rejected", count: rejectedPosts }
      ],
      timeline: Array.from(daysMap.values()),
      upcomingScheduled,
      recentFailedJobs,
      recentActivity,
      queueHealth
    });
  } catch (err) {
    return handleApiError(err, "/api/analytics");
  }
}
