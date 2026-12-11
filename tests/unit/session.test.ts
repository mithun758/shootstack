import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/db/client", () => ({ db: {} }));
process.env.AUTH_DEV_SECRET = "test-secret-test-secret";

describe("session cookie", () => {
  it("round-trips a user id", async () => {
    const { encodeSession, decodeSession } = await import("@/lib/auth/session");
    expect(decodeSession(encodeSession("abc"))).toBe("abc");
  });
  it("rejects tampering", async () => {
    const { encodeSession, decodeSession } = await import("@/lib/auth/session");
    const [, sig] = encodeSession("abc").split(".");
    expect(decodeSession(`other.${sig}`)).toBeNull();
    expect(decodeSession("abc.deadbeef")).toBeNull();
    expect(decodeSession(undefined)).toBeNull();
  });
});
