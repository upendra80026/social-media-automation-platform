import { NextResponse } from "next/server";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { updateProfileSchema } from "@/lib/validators";
import { AppError, handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err, "/api/profile");
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const data = updateProfileSchema.parse(body);

    let nextPasswordHash: string | undefined;
    if (data.newPassword) {
      if (!data.currentPassword) {
        throw new AppError("Current password is required to set a new password.", 400);
      }
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { passwordHash: true }
      });
      if (!dbUser || !(await verifyPassword(data.currentPassword, dbUser.passwordHash))) {
        throw new AppError("Current password is incorrect.", 400);
      }
      nextPasswordHash = await hashPassword(data.newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: sanitizeText(data.name),
        timezone: sanitizeText(data.timezone),
        ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {})
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        timezone: true
      }
    });

    await prisma.activityLog.create({
      data: {
        userId: user.id,
        action: nextPasswordHash ? "PROFILE_AND_PASSWORD_UPDATED" : "PROFILE_UPDATED",
        entityType: "User",
        entityId: user.id
      }
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err, "/api/profile");
  }
}
