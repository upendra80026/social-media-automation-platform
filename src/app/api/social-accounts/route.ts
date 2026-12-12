import { NextResponse } from "next/server";
import { requireBusinessOwnership, requireUser } from "@/lib/auth";
import { socialAccountSchema } from "@/lib/validators";
import { AppError, handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { z } from "zod";

export async function GET() {
  try {
    const user = await requireUser();
    const accounts = await prisma.socialAccount.findMany({
      where: { business: { userId: user.id } },
      include: { business: { select: { id: true, name: true } } },
      orderBy: [{ platform: "asc" }, { createdAt: "asc" }]
    });
    return NextResponse.json({ accounts });
  } catch (err) {
    return handleApiError(err, "/api/social-accounts");
  }
}

const createAccountSchema = socialAccountSchema.extend({
  businessId: z.string().min(1).optional()
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const data = createAccountSchema.parse(body);

    const targetBusinessId = data.businessId || user.businesses[0]?.id;
    if (!targetBusinessId) {
      throw new AppError("Create a business profile before connecting social accounts.", 400);
    }

    const business = await requireBusinessOwnership(targetBusinessId, user.id);
    if (!business) throw new NotFoundError("Business not found.");

    const cleanHandle = sanitizeText(data.accountHandle).startsWith("@")
      ? sanitizeText(data.accountHandle)
      : `@${sanitizeText(data.accountHandle)}`;

    const account = await prisma.socialAccount.create({
      data: {
        businessId: business.id,
        platform: data.platform,
        accountName: sanitizeText(data.accountName),
        accountHandle: cleanHandle,
        providerType: data.providerType,
        isConnected: data.isConnected
      }
    });

    await prisma.activityLog.create({
      data: {
        userId: user.id,
        businessId: business.id,
        action: "SOCIAL_ACCOUNT_CONNECTED",
        entityType: "SocialAccount",
        entityId: account.id,
        metadata: { platform: account.platform, providerType: account.providerType }
      }
    });

    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "/api/social-accounts");
  }
}

const toggleAccountSchema = z.object({
  id: z.string().min(1),
  isConnected: z.boolean().optional(),
  providerType: z.enum(["MOCK", "META"]).optional()
});

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const data = toggleAccountSchema.parse(body);

    const existing = await prisma.socialAccount.findFirst({
      where: { id: data.id, business: { userId: user.id } }
    });
    if (!existing) throw new NotFoundError("Social account not found.");

    const updated = await prisma.socialAccount.update({
      where: { id: existing.id },
      data: {
        ...(typeof data.isConnected === "boolean" ? { isConnected: data.isConnected } : {}),
        ...(data.providerType ? { providerType: data.providerType } : {})
      }
    });

    return NextResponse.json({ account: updated });
  } catch (err) {
    return handleApiError(err, "/api/social-accounts");
  }
}
