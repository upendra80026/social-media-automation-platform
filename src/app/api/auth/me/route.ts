import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const user = await requireUser();
    const socialAccounts = await prisma.socialAccount.findMany({
      where: { business: { userId: user.id } },
      orderBy: [{ platform: "asc" }, { createdAt: "asc" }]
    });

    return NextResponse.json({
      user,
      socialAccounts
    });
  } catch (err) {
    return handleApiError(err, "/api/auth/me");
  }
}
