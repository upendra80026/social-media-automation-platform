import { getEnv } from "@/lib/env";
import { PublishPayload, PublishResult, PublishingProvider, TransientPublishError } from "@/lib/publishing/types";

/**
 * Optional Real Meta Graph API Adapter.
 * Uses META_PAGE_ACCESS_TOKEN, META_FACEBOOK_PAGE_ID, and META_INSTAGRAM_ACCOUNT_ID.
 */
export class MetaPublishingProvider implements PublishingProvider {
  public readonly providerType = "META" as const;

  async publish(payload: PublishPayload): Promise<PublishResult> {
    const env = getEnv();
    if (!env.META_PAGE_ACCESS_TOKEN) {
      throw new Error("META_PAGE_ACCESS_TOKEN is required when PUBLISHING_PROVIDER=meta");
    }

    const fullMessage = [payload.caption, "", payload.cta, "", payload.hashtags.join(" ")].filter(Boolean).join("\n");

    if (payload.platform === "FACEBOOK") {
      const pageId = payload.externalAccountId || env.META_FACEBOOK_PAGE_ID;
      if (!pageId) {
        throw new Error("META_FACEBOOK_PAGE_ID is not configured.");
      }

      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.META_PAGE_ACCESS_TOKEN}`
        },
        body: JSON.stringify({ message: fullMessage })
      });

      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) {
          throw new TransientPublishError(`Meta Graph API transient error (${res.status})`);
        }
        throw new Error(`Meta Facebook publish failed: ${JSON.stringify(data)}`);
      }

      const id = String(data.id ?? "");
      return {
        success: true,
        provider: "META",
        isSimulation: false,
        externalPostId: id,
        permalink: `https://www.facebook.com/${id}`,
        message: "Published to Facebook via Meta Graph API.",
        rawResponse: data
      };
    }

    throw new Error(
      "Instagram Graph API publishing requires a public media container image URL; use MOCK provider or supply media attachment support."
    );
  }
}
