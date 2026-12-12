import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setSessionCookie, signSessionToken, verifyPassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { UnauthorizedError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    await enforceRateLimit({ key: `auth:login:${ip}`, limit: 25, windowSeconds: 60 });

    const body = await request.json();
    const data = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        businesses: {
          orderBy: { createdAt: "asc" },
          take: 1
        }
      }
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const valid = await verifyPassword(data.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role
    });
    await setSessionCookie(token);

    await prisma.activityLog.create({
      data: {
        userId: user.id,
        businessId: user.businesses[0]?.id ?? null,
        action: "USER_LOGIN",
        entityType: "User",
        entityId: user.id,
        ipAddress: ip
      }
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        timezone: user.timezone
      }
    });
  } catch (err) {
    return handleApiError(err, "/api/auth/login");
  }
}
