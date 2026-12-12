import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ForbiddenError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const job = await prisma.publishingJob.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, userId: true, name: true } },
        post: true,
        socialAccount: true,
        attempts: { orderBy: { attemptNumber: "asc" } }
      }
    });

    if (!job) throw new NotFoundError("Publishing job not found.");
    if (job.business.userId !== user.id) {
      throw new ForbiddenError("You do not have access to this publishing job.");
    }

    return NextResponse.json({ job });
  } catch (err) {
    return handleApiError(err, "/api/jobs/[id]");
  }
}
