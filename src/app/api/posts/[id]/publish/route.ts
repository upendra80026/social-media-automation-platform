import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { publishNowSchema } from "@/lib/validators";
import { handleApiError } from "@/lib/errors";
import { queuePostForPublishing } from "@/lib/publishing/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const data = publishNowSchema.parse(body);

    const result = await queuePostForPublishing({
      postId: id,
      userId: user.id,
      socialAccountId: data.socialAccountId,
      scheduledFor: null,
      idempotencyKey: data.idempotencyKey
    });

    return NextResponse.json(
      {
        queued: true,
        alreadyEnqueued: result.alreadyEnqueued,
        jobId: result.job.id,
        bullmqJobId: result.job.bullmqJobId,
        idempotencyKey: result.job.idempotencyKey,
        status: result.job.status,
        provider: result.job.provider
      },
      { status: 202 }
    );
  } catch (err) {
    return handleApiError(err, "/api/posts/[id]/publish");
  }
}
