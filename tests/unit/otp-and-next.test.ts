import { describe, expect, it } from "vitest";
import { countdown, hashCode, hashPhone, isTestNumber, maskPhone, newCode, normalisePhone, OTP, secondsUntil } from "@/lib/auth/otp";
import { loginUrlFor, safeNext } from "@/lib/auth/next-url";

process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";

describe("phone numbers", () => {
  it("normalises Indian mobiles however they are typed", () => {
    for (const s of ["98765 43210", "+91 98765-43210", "09876543210", "919876543210", "(98765) 43210"]) expect(normalisePhone(s)).toBe("+919876543210");
  });
  it("refuses what cannot be a mobile number", () => { for (const s of ["", "12345", "5876543210", "+1 415 555 0100", "98765432100", "abcdefghij"]) expect(normalisePhone(s)).toBeNull(); });
  it("masks all but the first two and last four digits", () => { expect(maskPhone("+919876543210")).toBe("+91 98••••3210"); expect(maskPhone("junk")).toBe("••••"); });
});

describe("codes", () => {
  it("are six digits, zero padded, and not all the same", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) { const c = newCode(); expect(c).toMatch(/^\d{6}$/); seen.add(c); }
    expect(seen.size).toBeGreaterThan(150);
  });
  it("hash the same way twice, differently per number, and never contain the code", () => {
    expect(hashCode("+919876543210", "123456")).toBe(hashCode("+919876543210", "123456"));
    expect(hashCode("+919876543210", "123456")).not.toBe(hashCode("+919876543211", "123456"));
    expect(hashCode("+919876543210", "123456")).not.toContain("123456");
    expect(hashPhone("+919876543210")).not.toContain("9876543210");
  });
  it("say how long is left, as a clock", () => {
    expect(secondsUntil(new Date(1_042_000), new Date(1_000_000))).toBe(42);
    expect(secondsUntil(new Date(0), new Date(5))).toBe(0);
    expect(countdown(42)).toBe("00:42"); expect(countdown(600)).toBe("10:00");
  });
  it("have the limits the brief asks for", () => { expect(OTP).toMatchObject({ LENGTH: 6, MAX_ATTEMPTS: 5, RESEND_MS: 60_000, TTL_MS: 600_000 }); });
});

describe("the fixed test code", () => {
  const list = { OTP_TEST_NUMBERS: "+919000000011, 9000000002" };
  it("works for listed numbers in development", () => { expect(isTestNumber("+919000000011", { ...list, NODE_ENV: "development" })).toBe(true); expect(isTestNumber("+919000000002", { ...list, NODE_ENV: "test" })).toBe(true); });
  it("never works for an unlisted number", () => { expect(isTestNumber("+919876543210", { ...list, NODE_ENV: "development" })).toBe(false); });
  it("is refused in production unless the deployment is a demo", () => {
    expect(isTestNumber("+919000000011", { ...list, NODE_ENV: "production" })).toBe(false);
    expect(isTestNumber("+919000000011", { ...list, NODE_ENV: "production", DEMO_MODE: "0" })).toBe(false);
    expect(isTestNumber("+919000000011", { ...list, NODE_ENV: "production", DEMO_MODE: "1" })).toBe(true);
  });
  it("accepts a prefix ending in *, for a whole range of test numbers", () => {
    const env = { OTP_TEST_NUMBERS: "+919000*", NODE_ENV: "development" };
    expect(isTestNumber("+919000123456", env)).toBe(true); expect(isTestNumber("+919000000011", env)).toBe(true);
    expect(isTestNumber("+919001123456", env)).toBe(false); expect(isTestNumber("+919876543210", env)).toBe(false);
    expect(isTestNumber("+919000123456", { ...env, NODE_ENV: "production" })).toBe(false);
  });
  it("is off when no list is given", () => { expect(isTestNumber("+919000000011", { NODE_ENV: "development" })).toBe(false); });
});

describe("where to go after signing in", () => {
  it("keeps a path on this site, with its query", () => {
    expect(safeNext("/shoots/abc?reading=1", "/x")).toBe("/shoots/abc?reading=1");
    expect(safeNext("/orders", "/x")).toBe("/orders");
  });
  it("refuses anything that leaves the site", () => {
    for (const bad of ["https://evil.example/x", "//evil.example", "/\\evil.example", "javascript:alert(1)", "evil", "/%0d%0aSet-Cookie:x", "/a\nb", "/" + "a".repeat(600)]) expect(safeNext(bad, "/x"), bad).toBe("/x");
  });
  it("never sends someone back to a sign-in page", () => { for (const p of ["/login", "/login?next=/a", "/signup", "/signup/x"]) expect(safeNext(p, "/x")).toBe("/x"); });
  it("falls back when there is nothing", () => { expect(safeNext(null, "/x")).toBe("/x"); expect(safeNext(undefined, "/x")).toBe("/x"); expect(safeNext("", "/x")).toBe("/x"); });
  it("builds the sign-in link for a protected path", () => {
    expect(loginUrlFor("/shoots/abc?reading=1")).toBe("/login?next=%2Fshoots%2Fabc%3Freading%3D1");
    expect(loginUrlFor("/")).toBe("/login"); expect(loginUrlFor("https://evil.example")).toBe("/login");
  });
});
