import { describe, it, expect, vi, beforeEach } from "vitest";
import { resetEnvCache } from "@/lib/env";

const mockTx = {
  post: {
    findUnique: vi.fn(),
    update: vi.fn()
  },
  publishingJob: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn()
  },
  publishingAttempt: {
    upsert: vi.fn(),
    update: vi.fn()
  },
  socialAccount: {
    findFirst: vi.fn()
  },
  postVersion: {
    create: vi.fn()
  },
  approval: {
    create: vi.fn()
  },
  activityLog: {
    create: vi.fn()
  }
};

const mockPrisma = {
  $transaction: vi.fn(async (arg: unknown) => {
    if (typeof arg === "function") {
      return arg(mockTx);
    }
    return Promise.all(arg as Promise<unknown>[]);
  }),
  post: mockTx.post,
  publishingJob: mockTx.publishingJob,
  publishingAttempt: mockTx.publishingAttempt,
  activityLog: mockTx.activityLog
};

const mockEnqueue = vi.fn().mockResolvedValue("pub_job_1");
const mockCancelQueue = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/queue", () => ({
  enqueuePublishingJob: mockEnqueue,
  cancelQueuedBullmqJob: mockCancelQueue
}));

describe("Approval Rules, Scheduling, Idempotency & Retries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SESSION_SECRET = "unit-test-secret-key-at-least-32-chars-long";
    process.env.PUBLISHING_PROVIDER = "mock";
    process.env.MOCK_FAILURE_RATE = "0";
    resetEnvCache();
  });

  it("CRITICAL RULE: never queues or schedules an unapproved post (DRAFT / PENDING_APPROVAL / REJECTED / EDITED)", async () => {
    const { queuePostForPublishing } = await import("@/lib/publishing/service");

    for (const status of ["DRAFT", "PENDING_APPROVAL", "REJECTED", "EDITED"] as const) {
      mockTx.post.findUnique.mockResolvedValueOnce({
        id: "post_1",
        businessId: "biz_1",
        authorId: "user_1",
        status,
        publishStatus: "IDLE",
        currentVersion: 1,
        business: { userId: "user_1" },
        socialAccount: null
      });

      await expect(
        queuePostForPublishing({
          postId: "post_1",
          userId: "user_1",
          scheduledFor: new Date(Date.now() + 60_000)
        })
      ).rejects.toMatchObject({ statusCode: 409, code: "CONFLICT" });
    }

    expect(mockEnqueue).not.toHaveBeenCalled();
  });

  it("blocks unauthorized users from publishing another user's post", async () => {
    const { queuePostForPublishing } = await import("@/lib/publishing/service");

    mockTx.post.findUnique.mockResolvedValueOnce({
      id: "post_1",
      businessId: "biz_1",
      authorId: "owner_1",
      status: "APPROVED",
      publishStatus: "IDLE",
      business: { userId: "owner_1" }
    });

    await expect(
      queuePostForPublishing({
        postId: "post_1",
        userId: "attacker_99"
      })
    ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
  });

  it("enforces idempotency and prevents duplicate publishing jobs", async () => {
    const { queuePostForPublishing, executePublishingJob } = await import("@/lib/publishing/service");

    mockTx.post.findUnique.mockResolvedValueOnce({
      id: "post_1",
      businessId: "biz_1",
      authorId: "user_1",
      status: "APPROVED",
      publishStatus: "QUEUED",
      currentVersion: 1,
      business: { userId: "user_1" },
      socialAccount: null
    });
    mockTx.publishingJob.findFirst.mockResolvedValueOnce({
      id: "job_existing",
      idempotencyKey: "idem_existing",
      status: "QUEUED"
    });

    const queueRes = await queuePostForPublishing({ postId: "post_1", userId: "user_1" });
    expect(queueRes.alreadyEnqueued).toBe(true);
    expect(mockEnqueue).not.toHaveBeenCalled();

    // Also test worker-level idempotency guard when job is already PUBLISHED
    mockTx.publishingJob.findUnique.mockResolvedValueOnce({
      id: "job_done",
      postId: "post_1",
      status: "PUBLISHED",
      externalPostId: "sim_facebook_abc123",
      post: { status: "APPROVED", publishStatus: "PUBLISHED" }
    });

    const execRes = await executePublishingJob("job_done", 1, 4);
    expect(execRes).toEqual({
      skipped: true,
      reason: "ALREADY_PUBLISHED",
      externalPostId: "sim_facebook_abc123"
    });
  });

  it("worker refuses to publish if post approval was invalidated before execution", async () => {
    const { executePublishingJob } = await import("@/lib/publishing/service");

    mockTx.publishingJob.findUnique.mockResolvedValueOnce({
      id: "job_1",
      postId: "post_1",
      businessId: "biz_1",
      status: "QUEUED",
      provider: "MOCK",
      platform: "FACEBOOK",
      idempotencyKey: "idem_1",
      post: { status: "EDITED", publishStatus: "QUEUED", caption: "Edited copy" }
    });

    const outcome = await executePublishingJob("job_1", 1, 4);
    expect(outcome).toEqual({ skipped: true, reason: "POST_NOT_APPROVED" });
  });

  it("handles transient failure retries cleanly and marks non-final failures as QUEUED for backoff retry", async () => {
    const { executePublishingJob } = await import("@/lib/publishing/service");

    mockTx.publishingJob.findUnique.mockResolvedValueOnce({
      id: "job_retry",
      postId: "post_retry",
      businessId: "biz_1",
      status: "QUEUED",
      provider: "MOCK",
      platform: "FACEBOOK",
      idempotencyKey: "idem_retry",
      post: {
        id: "post_retry",
        status: "APPROVED",
        publishStatus: "QUEUED",
        caption: "Test post [SIMULATE_TRANSIENT_ERROR]",
        hashtags: ["#test"],
        cta: "Learn more"
      },
      socialAccount: { accountHandle: "@demo", externalAccountId: null }
    });

    await expect(executePublishingJob("job_retry", 1, 4)).rejects.toThrow(/transient/i);
    expect(mockTx.publishingJob.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: "job_retry" },
        data: expect.objectContaining({ status: "QUEUED" })
      })
    );
  });

  it("invalidates prior approval and cancels open jobs when an approved post is edited via PATCH /api/posts/[id]", async () => {
    vi.doMock("@/lib/auth", () => ({
      requireUser: vi.fn().mockResolvedValue({ id: "user_1", email: "u@test.com", role: "USER" }),
      requirePostOwnership: vi.fn().mockResolvedValue({
        id: "post_approved",
        businessId: "biz_1",
        authorId: "user_1",
        title: "Original Title",
        platform: "FACEBOOK",
        topic: "Coffee",
        tone: "Warm",
        caption: "Original approved caption text",
        hashtags: ["#coffee"],
        cta: "Visit today",
        suggestedPostingTime: "10:00 AM",
        status: "APPROVED",
        publishStatus: "SCHEDULED",
        currentVersion: 1,
        business: { name: "Cafe", description: "Neighborhood coffee shop." },
        keywords: ""
      })
    }));

    mockTx.publishingJob.findMany.mockResolvedValueOnce([
      { id: "open_job_1", bullmqJobId: "pub_open_job_1" }
    ]);
    mockTx.post.update.mockResolvedValueOnce({
      id: "post_approved",
      status: "EDITED",
      publishStatus: "IDLE",
      currentVersion: 2
    });

    const { PATCH } = await import("@/app/api/posts/[id]/route");
    const req = new Request("http://localhost:3000/api/posts/post_approved", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        caption: "Updated caption text that invalidates approval"
      })
    });

    const res = await PATCH(req, { params: Promise.resolve({ id: "post_approved" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.approvalInvalidated).toBe(true);
    expect(body.post.status).toBe("EDITED");
    expect(mockTx.approval.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ decision: "INVALIDATED" })
      })
    );
    expect(mockCancelQueue).toHaveBeenCalledWith("pub_open_job_1");
  });
});
