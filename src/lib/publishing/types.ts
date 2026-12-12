import { ProviderType, SocialPlatform } from "@prisma/client";

export interface PublishPayload {
  publishingJobId: string;
  postId: string;
  platform: SocialPlatform;
  caption: string;
  hashtags: string[];
  cta: string;
  accountHandle?: string | null;
  externalAccountId?: string | null;
  idempotencyKey: string;
}

export interface PublishResult {
  success: boolean;
  provider: ProviderType;
  isSimulation: boolean;
  externalPostId: string;
  permalink: string;
  message: string;
  rawResponse: Record<string, unknown>;
}

export class TransientPublishError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TransientPublishError";
  }
}

export interface PublishingProvider {
  readonly providerType: ProviderType;
  publish(payload: PublishPayload): Promise<PublishResult>;
}
