import { describe, it, expect, vi, beforeEach } from "vitest";

const countMock = vi.fn();
const findManyMock = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    post: { count: countMock, findMany: findManyMock },
    publishingJob: { count: countMock, findMany: findManyMock },
    activityLog: { findMany: findManyMock }
  }
}));

vi.mock("@/lib/auth", () => ({
  requireUser: vi.fn().mockResolvedValue({
    id: "user_1",
    email: "demo@socialpilot.ai",
    role: "USER"
  })
}));

vi.mock("@/lib/queue", () => ({
  getQueueHealthMetrics: vi.fn().mockResolvedValue({
    connected: true,
    counts: { waiting: 0, active: 0, delayed: 1, completed: 3, failed: 0 }
  })
}));

describe("Dashboard Statistics API (/api/analytics)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("computes live database statistics and platform distribution", async () => {
    // 11 post/job counts in Promise.all + 2 extra job counts afterwards
    countMock
      .mockResolvedValueOnce(10) // totalPosts
      .mockResolvedValueOnce(2)  // draftPosts
      .mockResolvedValueOnce(3)  // pendingApprovals
      .mockResolvedValueOnce(4)  // approvedPosts
      .mockResolvedValueOnce(1)  // rejectedPosts
      .mockResolvedValueOnce(0)  // editedPosts
      .mockResolvedValueOnce(2)  // scheduledPosts
      .mockResolvedValueOnce(2)  // publishedPosts
      .mockResolvedValueOnce(1)  // failedJobsCount
      .mockResolvedValueOnce(6)  // facebookCount
      .mockResolvedValueOnce(4)  // instagramCount
      .mockResolvedValueOnce(5)  // totalJobs
      .mockResolvedValueOnce(2); // succeededJobs

    findManyMock.mockResolvedValue([]);

    const { GET } = await import("@/app/api/analytics/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.stats).toMatchObject({
      totalPosts: 10,
      draftPosts: 2,
      pendingApprovals: 3,
      approvedPosts: 4,
      scheduledPosts: 2,
      publishedPosts: 2,
      failedJobs: 1,
      publishSuccessRate: 67
    });
    expect(body.platformDistribution).toEqual([
      { platform: "Facebook", count: 6 },
      { platform: "Instagram", count: 4 }
    ]);
    expect(body.queueHealth.connected).toBe(true);
  });
});
