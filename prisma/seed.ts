import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const demoEmail = "demo@socialpilot.ai";
  const existing = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (existing) {
    console.log("Demo seed data already present; skipping duplicate seed.");
    return;
  }

  const passwordHash = await bcrypt.hash("DemoPass123!", 12);

  const user = await prisma.user.create({
    data: {
      email: demoEmail,
      name: "Alex Morgan",
      passwordHash,
      role: "USER",
      timezone: "America/New_York"
    }
  });

  const business = await prisma.business.create({
    data: {
      userId: user.id,
      name: "Verdant Roasters Co.",
      industry: "Specialty Coffee & Cafe",
      description:
        "Verdant Roasters Co. is a neighborhood specialty coffee roastery and cafe offering small-batch single-origin beans, espresso drinks, and seasonal cold brew flights.",
      targetAudience: "Local coffee enthusiasts, remote workers, and weekend brunch regulars",
      defaultTone: "Warm & Community-Focused",
      website: "https://verdantroasters.example.com"
    }
  });

  const fbAccount = await prisma.socialAccount.create({
    data: {
      businessId: business.id,
      platform: "FACEBOOK",
      accountName: "Verdant Roasters Page",
      accountHandle: "@verdantroasters_fb",
      providerType: "MOCK",
      isConnected: true
    }
  });

  const igAccount = await prisma.socialAccount.create({
    data: {
      businessId: business.id,
      platform: "INSTAGRAM",
      accountName: "Verdant Roasters IG",
      accountHandle: "@verdantroasters",
      providerType: "MOCK",
      isConnected: true
    }
  });

  const now = new Date();
  const inTwoDays = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  const fourDaysAgo = new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000);

  // 1. Draft post
  const draftPost = await prisma.post.create({
    data: {
      businessId: business.id,
      authorId: user.id,
      socialAccountId: igAccount.id,
      title: "Weekend Single-Origin Pour-Over Spotlight",
      platform: "INSTAGRAM",
      topic: "Single-origin pour-over menu",
      tone: "Warm & Inviting",
      caption:
        "Slow down this weekend with a fresh single-origin pour-over brewed to order at our espresso bar. Stop by to explore tasting notes and chat with our roasters.",
      hashtags: ["#SpecialtyCoffee", "#PourOver", "#VerdantRoasters", "#WeekendCoffee"],
      cta: "Visit our cafe bar this Saturday or ask a barista for today's roast profile.",
      suggestedPostingTime: "Saturday 9:00 AM",
      status: "DRAFT",
      publishStatus: "IDLE",
      currentVersion: 1,
      aiGenerated: true,
      aiModel: "gemini-2.5-flash"
    }
  });
  await prisma.postVersion.create({
    data: {
      postId: draftPost.id,
      versionNumber: 1,
      caption: draftPost.caption,
      hashtags: draftPost.hashtags,
      cta: draftPost.cta,
      suggestedPostingTime: draftPost.suggestedPostingTime,
      editedById: user.id,
      changeSummary: "Initial draft"
    }
  });

  // 2. Pending approval post
  const pendingPost = await prisma.post.create({
    data: {
      businessId: business.id,
      authorId: user.id,
      socialAccountId: fbAccount.id,
      title: "Remote Work Morning Espresso & Wi-Fi",
      platform: "FACEBOOK",
      topic: "Morning workspace & coffee pairing",
      tone: "Friendly & Practical",
      caption:
        "Looking for a quiet morning spot to tackle your to-do list? Our cafe tables are open early with fresh batch-brewed coffee and espresso drinks ready when you arrive.",
      hashtags: ["#CoffeeShop", "#RemoteWork", "#MorningCoffee"],
      cta: "Drop by early this week and share your go-to morning order in the comments.",
      suggestedPostingTime: "Tuesday 8:30 AM",
      status: "PENDING_APPROVAL",
      publishStatus: "IDLE",
      currentVersion: 1
    }
  });
  await prisma.postVersion.create({
    data: {
      postId: pendingPost.id,
      versionNumber: 1,
      caption: pendingPost.caption,
      hashtags: pendingPost.hashtags,
      cta: pendingPost.cta,
      suggestedPostingTime: pendingPost.suggestedPostingTime,
      editedById: user.id,
      changeSummary: "Submitted for editorial approval"
    }
  });
  await prisma.approval.create({
    data: {
      postId: pendingPost.id,
      versionNumber: 1,
      reviewerId: user.id,
      decision: "SUBMITTED",
      reason: "Ready for weekly content review"
    }
  });

  // 3. Approved & Scheduled post
  const scheduledPost = await prisma.post.create({
    data: {
      businessId: business.id,
      authorId: user.id,
      socialAccountId: igAccount.id,
      title: "Seasonal Cold Brew Flight Launch",
      platform: "INSTAGRAM",
      topic: "Seasonal cold brew tasting flight",
      tone: "Vibrant & Concise",
      caption:
        "Three cold brew profiles, one tasting flight. Compare our classic slow-steeped blend alongside seasonal infusions crafted right in our roastery.",
      hashtags: ["#ColdBrew", "#CoffeeFlight", "#CafeLife", "#VerdantRoasters"],
      cta: "Tag a friend you want to share a flight with this week.",
      suggestedPostingTime: "Thursday 11:00 AM",
      status: "APPROVED",
      publishStatus: "SCHEDULED",
      approvedAt: now,
      approvedById: user.id,
      scheduledFor: inTwoDays,
      currentVersion: 1
    }
  });
  await prisma.postVersion.create({
    data: {
      postId: scheduledPost.id,
      versionNumber: 1,
      caption: scheduledPost.caption,
      hashtags: scheduledPost.hashtags,
      cta: scheduledPost.cta,
      suggestedPostingTime: scheduledPost.suggestedPostingTime,
      editedById: user.id,
      changeSummary: "Approved and scheduled"
    }
  });
  await prisma.approval.create({
    data: {
      postId: scheduledPost.id,
      versionNumber: 1,
      reviewerId: user.id,
      decision: "APPROVED",
      reason: "Brand voice and details verified"
    }
  });
  await prisma.publishingJob.create({
    data: {
      postId: scheduledPost.id,
      businessId: business.id,
      socialAccountId: igAccount.id,
      idempotencyKey: `seed_sched_${scheduledPost.id}`,
      platform: "INSTAGRAM",
      provider: "MOCK",
      status: "SCHEDULED",
      scheduledFor: inTwoDays
    }
  });

  // 4. Published post (Simulated Mock Publish)
  const publishedPost = await prisma.post.create({
    data: {
      businessId: business.id,
      authorId: user.id,
      socialAccountId: fbAccount.id,
      title: "Roast Day Behind the Scenes",
      platform: "FACEBOOK",
      topic: "Small-batch roasting process",
      tone: "Authentic & Educational",
      caption:
        "Every Tuesday morning starts in the roastery checking bean moisture, airflow, and roast curves for our small-batch whole bean bags.",
      hashtags: ["#CoffeeRoastery", "#SmallBatch", "#BehindTheScenes"],
      cta: "Stop by the counter to pick up freshly bagged beans or ask about this week's roast.",
      suggestedPostingTime: "Tuesday 10:00 AM",
      status: "APPROVED",
      publishStatus: "PUBLISHED",
      approvedAt: fourDaysAgo,
      approvedById: user.id,
      publishedAt: twoDaysAgo,
      currentVersion: 1
    }
  });
  await prisma.postVersion.create({
    data: {
      postId: publishedPost.id,
      versionNumber: 1,
      caption: publishedPost.caption,
      hashtags: publishedPost.hashtags,
      cta: publishedPost.cta,
      suggestedPostingTime: publishedPost.suggestedPostingTime,
      editedById: user.id,
      changeSummary: "Approved draft"
    }
  });
  await prisma.approval.create({
    data: {
      postId: publishedPost.id,
      versionNumber: 1,
      reviewerId: user.id,
      decision: "APPROVED",
      reason: "Approved for immediate mock publish"
    }
  });
  const pubJob = await prisma.publishingJob.create({
    data: {
      postId: publishedPost.id,
      businessId: business.id,
      socialAccountId: fbAccount.id,
      idempotencyKey: `seed_pub_${publishedPost.id}`,
      platform: "FACEBOOK",
      provider: "MOCK",
      status: "PUBLISHED",
      attemptsMade: 1,
      externalPostId: "sim_facebook_demo001",
      simulatedResponse: {
        simulated: true,
        provider: "MOCK_PUBLISHING_PROVIDER",
        note: "Simulated demonstration record; no real Facebook post was published."
      },
      completedAt: twoDaysAgo
    }
  });
  await prisma.publishingAttempt.create({
    data: {
      publishingJobId: pubJob.id,
      attemptNumber: 1,
      status: "SUCCEEDED",
      provider: "MOCK",
      durationMs: 124,
      startedAt: twoDaysAgo,
      finishedAt: twoDaysAgo,
      responsePayload: { simulated: true, externalPostId: "sim_facebook_demo001" }
    }
  });

  // 5. Rejected post
  const rejectedPost = await prisma.post.create({
    data: {
      businessId: business.id,
      authorId: user.id,
      socialAccountId: igAccount.id,
      title: "Spring Promo Draft (Needs Factual Revision)",
      platform: "INSTAGRAM",
      topic: "Seasonal loyalty perk",
      tone: "Upbeat",
      caption: "Come enjoy our #1 coffee deal in the city with guaranteed satisfaction on every cup.",
      hashtags: ["#CoffeeDeal", "#Cafe"],
      cta: "Visit us today!",
      status: "REJECTED",
      publishStatus: "IDLE",
      rejectedAt: fourDaysAgo,
      rejectionReason: "Contains unsupported superlative ('#1 in the city') and guarantee wording. Rewrite with factual cafe offerings.",
      currentVersion: 1
    }
  });
  await prisma.approval.create({
    data: {
      postId: rejectedPost.id,
      versionNumber: 1,
      reviewerId: user.id,
      decision: "REJECTED",
      reason: rejectedPost.rejectionReason
    }
  });

  // 6. Failed job post (for Failed Jobs monitoring & Retry testing)
  const failedPost = await prisma.post.create({
    data: {
      businessId: business.id,
      authorId: user.id,
      socialAccountId: fbAccount.id,
      title: "Roaster Q&A Live Session Announcement",
      platform: "FACEBOOK",
      topic: "Community Q&A event",
      tone: "Conversational",
      caption:
        "Got questions about grind size or home brewing ratios? Join our head roaster at the shop counter this Friday afternoon for open Q&A.",
      hashtags: ["#HomeBrewing", "#CoffeeTips", "#VerdantRoasters"],
      cta: "Comment your brewing questions below ahead of Friday.",
      status: "APPROVED",
      publishStatus: "FAILED",
      approvedAt: twoDaysAgo,
      approvedById: user.id,
      currentVersion: 1
    }
  });
  await prisma.approval.create({
    data: {
      postId: failedPost.id,
      versionNumber: 1,
      reviewerId: user.id,
      decision: "APPROVED",
      reason: "Approved"
    }
  });
  const failedJob = await prisma.publishingJob.create({
    data: {
      postId: failedPost.id,
      businessId: business.id,
      socialAccountId: fbAccount.id,
      idempotencyKey: `seed_failed_${failedPost.id}`,
      platform: "FACEBOOK",
      provider: "MOCK",
      status: "FAILED",
      attemptsMade: 4,
      maxAttempts: 4,
      lastError: "Mock provider simulated transient 503 upstream timeout after 4 attempts."
    }
  });
  await prisma.publishingAttempt.createMany({
    data: [1, 2, 3, 4].map((num) => ({
      publishingJobId: failedJob.id,
      attemptNumber: num,
      status: "FAILED",
      provider: "MOCK",
      errorMessage: "Mock provider simulated transient 503 upstream timeout.",
      durationMs: 110 + num * 15,
      startedAt: twoDaysAgo,
      finishedAt: twoDaysAgo
    }))
  });

  await prisma.activityLog.createMany({
    data: [
      {
        userId: user.id,
        businessId: business.id,
        postId: publishedPost.id,
        action: "POST_PUBLISHED_SIMULATED",
        entityType: "PublishingJob",
        entityId: pubJob.id,
        metadata: { platform: "FACEBOOK", isSimulation: true }
      },
      {
        userId: user.id,
        businessId: business.id,
        postId: failedPost.id,
        action: "POST_PUBLISH_FAILED",
        entityType: "PublishingJob",
        entityId: failedJob.id,
        metadata: { platform: "FACEBOOK", attemptsMade: 4 }
      },
      {
        userId: user.id,
        businessId: business.id,
        postId: scheduledPost.id,
        action: "POST_SCHEDULED",
        entityType: "PublishingJob",
        entityId: scheduledPost.id,
        metadata: { platform: "INSTAGRAM" }
      }
    ]
  });

  console.log("Seed completed successfully! Demo login: demo@socialpilot.ai / DemoPass123!");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
