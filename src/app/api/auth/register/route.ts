import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie, signSessionToken } from "@/lib/auth";
import { registerSchema } from "@/lib/validators";
import { ConflictError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/sanitize";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    await enforceRateLimit({ key: `auth:register:${ip}`, limit: 15, windowSeconds: 60 });

    const body = await request.json();
    const data = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new ConflictError("An account with this email already exists.");
    }

    const passwordHash = await hashPassword(data.password);
    const businessName = sanitizeText(data.businessName || `${data.name}'s Brand`);
    const industry = sanitizeText(data.industry || "Digital Services");

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: sanitizeText(data.name),
          email: data.email,
          passwordHash,
          role: "USER"
        }
      });

      const business = await tx.business.create({
        data: {
          userId: user.id,
          name: businessName,
          industry,
          description: `${businessName} operates in the ${industry} sector.`,
          targetAudience: "General online customers and community members",
          defaultTone: "Professional"
        }
      });

      await tx.socialAccount.createMany({
        data: [
          {
            businessId: business.id,
            platform: "FACEBOOK",
            accountName: `${businessName} Page`,
            accountHandle: `@${businessName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "brand"}_fb`,
            providerType: "MOCK",
            isConnected: true
          },
          {
            businessId: business.id,
            platform: "INSTAGRAM",
            accountName: `${businessName} IG`,
            accountHandle: `@${businessName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "brand"}_ig`,
            providerType: "MOCK",
            isConnected: true
          }
        ]
      });

      await tx.activityLog.create({
        data: {
          userId: user.id,
          businessId: business.id,
          action: "USER_REGISTERED",
          entityType: "User",
          entityId: user.id,
          ipAddress: ip
        }
      });

      return { user, business };
    });

    const token = await signSessionToken({
      sub: created.user.id,
      email: created.user.email,
      role: created.user.role
    });
    await setSessionCookie(token);

    return NextResponse.json(
      {
        user: {
          id: created.user.id,
          email: created.user.email,
          name: created.user.name,
          role: created.user.role
        },
        business: created.business
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "/api/auth/register");
  }
}
