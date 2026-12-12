import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const user = await requireUser();
    const logs = await prisma.activityLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        post: { select: { id: true, title: true, platform: true } }
      }
    });

    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err, "/api/activity");
  }
}
