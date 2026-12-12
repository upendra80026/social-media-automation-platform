import crypto from "crypto";
import { getEnv } from "@/lib/env";
import { PublishPayload, PublishResult, PublishingProvider, TransientPublishError } from "@/lib/publishing/types";

/**
 * Clearly labelled MOCK PUBLISHING PROVIDER.
 * Simulates Facebook & Instagram publishing deterministically for safe end-to-end verification
 * without making real external social posts.
 */
export class MockPublishingProvider implements PublishingProvider {
  public readonly providerType = "MOCK" as const;

  async publish(payload: PublishPayload): Promise<PublishResult> {
    const { MOCK_FAILURE_RATE } = getEnv();

    // Small realistic network simulation
    await new Promise((resolve) => setTimeout(resolve, 120));

    // Support deterministic failure simulation via caption marker or configurable failure rate
    if (payload.caption.includes("[SIMULATE_TRANSIENT_ERROR]")) {
      throw new TransientPublishError("Mock provider simulated transient 503 upstream timeout.");
    }

    if (MOCK_FAILURE_RATE > 0 && Math.random() < MOCK_FAILURE_RATE) {
      throw new TransientPublishError(
        `Mock provider simulated transient rate-limit error (MOCK_FAILURE_RATE=${MOCK_FAILURE_RATE}).`
      );
    }

    const digest = crypto.createHash("sha256").update(payload.idempotencyKey).digest("hex").slice(0, 12);
    const simulatedId = `sim_${payload.platform.toLowerCase()}_${digest}`;

    return {
      success: true,
      provider: "MOCK",
      isSimulation: true,
      externalPostId: simulatedId,
      permalink: `https://mock-social.socialpilot.local/${payload.platform.toLowerCase()}/posts/${simulatedId}`,
      message: `SIMULATED PUBLISH (${payload.platform}): Post was processed by the Mock Publishing Provider. No real ${payload.platform} post was published.`,
      rawResponse: {
        simulated: true,
        provider: "MOCK_PUBLISHING_PROVIDER",
        platform: payload.platform,
        idempotencyKey: payload.idempotencyKey,
        simulatedPostId: simulatedId,
        accountHandle: payload.accountHandle ?? "@mock_account",
        characterCount: payload.caption.length,
        hashtagCount: payload.hashtags.length,
        timestamp: new Date().toISOString()
      }
    };
  }
}
