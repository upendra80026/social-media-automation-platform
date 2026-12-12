import { describe, it, expect, vi, beforeEach } from "vitest";
import { hashPassword, verifyPassword, signSessionToken, verifySessionToken } from "@/lib/auth";
import { resetEnvCache } from "@/lib/env";

describe("Authentication & Session Security", () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = "unit-test-secret-key-at-least-32-chars-long";
    resetEnvCache();
  });

  it("hashes and verifies passwords securely with bcrypt", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(hash).not.toBe("StrongPass123!");
    expect(await verifyPassword("StrongPass123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("signs and verifies JWT session tokens and rejects tampered tokens", async () => {
    const token = await signSessionToken({
      sub: "user_123",
      email: "alex@example.com",
      role: "USER"
    });

    const verified = await verifySessionToken(token);
    expect(verified).toEqual({
      sub: "user_123",
      email: "alex@example.com",
      role: "USER"
    });

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(await verifySessionToken(tampered)).toBeNull();
  });

  it("returns 401 when unauthenticated requests call protected endpoints", async () => {
    vi.mock("next/headers", () => ({
      cookies: async () => ({
        get: () => undefined,
        set: vi.fn(),
        delete: vi.fn()
      })
    }));

    const { GET } = await import("@/app/api/posts/route");
    const response = await GET(new Request("http://localhost:3000/api/posts"));
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
  });
});
