import { NextResponse } from "next/server";
import { requireBusinessOwnership, requireUser } from "@/lib/auth";
import { businessSchema } from "@/lib/validators";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { z } from "zod";

export async function GET() {
  try {
    const user = await requireUser();
    const businesses = await prisma.business.findMany({
      where: { userId: user.id },
      include: {
        socialAccounts: true,
        _count: {
          select: { posts: true }
        }
      },
      orderBy: { createdAt: "asc" }
    });
    return NextResponse.json({ businesses });
  } catch (err) {
    return handleApiError(err, "/api/businesses");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const data = businessSchema.parse(body);

    const business = await prisma.$transaction(async (tx) => {
      const created = await tx.business.create({
        data: {
          userId: user.id,
          name: sanitizeText(data.name),
          industry: sanitizeText(data.industry),
          description: sanitizeText(data.description),
          targetAudience: sanitizeText(data.targetAudience),
          defaultTone: sanitizeText(data.defaultTone),
          website: data.website || null
        }
      });

      const slug = created.name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 18) || "brand";
      await tx.socialAccount.createMany({
        data: [
          {
            businessId: created.id,
            platform: "FACEBOOK",
            accountName: `${created.name} Page`,
            accountHandle: `@${slug}_fb`,
            providerType: "MOCK",
            isConnected: true
          },
          {
            businessId: created.id,
            platform: "INSTAGRAM",
            accountName: `${created.name} Instagram`,
            accountHandle: `@${slug}_ig`,
            providerType: "MOCK",
            isConnected: true
          }
        ]
      });

      return created;
    });

    return NextResponse.json({ business }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "/api/businesses");
  }
}

const patchBusinessSchema = businessSchema.extend({
  id: z.string().min(1)
});

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const data = patchBusinessSchema.parse(body);

    const existing = await requireBusinessOwnership(data.id, user.id);
    if (!existing) throw new NotFoundError("Business profile not found.");

    const updated = await prisma.business.update({
      where: { id: existing.id },
      data: {
        name: sanitizeText(data.name),
        industry: sanitizeText(data.industry),
        description: sanitizeText(data.description),
        targetAudience: sanitizeText(data.targetAudience),
        defaultTone: sanitizeText(data.defaultTone),
        website: data.website || null
      }
    });

    await prisma.activityLog.create({
      data: {
        userId: user.id,
        businessId: updated.id,
        action: "BUSINESS_UPDATED",
        entityType: "Business",
        entityId: updated.id
      }
    });

    return NextResponse.json({ business: updated });
  } catch (err) {
    return handleApiError(err, "/api/businesses");
  }
}
