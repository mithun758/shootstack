import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";
process.env.OTP_TEST_NUMBERS = "+919000*";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;

run("one-time codes against real Postgres", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = Math.floor(Math.random() * 9_000_000 + 1_000_000);
  const phone = (n: number) => `+9190009${String(tag).slice(-4)}${n}${n}`.slice(0, 13); // inside the test range
  const real = (n: number) => `+9198${String(tag).padStart(7, "0").slice(-7)}${n}`.slice(0, 13); // outside it
  const used: string[] = [];
  const logs: string[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((...a) => { logs.push(a.join(" ")); });

  beforeAll(() => { used.length = 0; });
  afterAll(async () => {
    const { hashPhone } = await import("@/lib/auth/otp");
    await db.otpChallenge.deleteMany({ where: { phoneHash: { in: used.map(hashPhone) } } });
    spy.mockRestore();
    await db.$disconnect();
  });

  async function api() { return { ...(await import("@/lib/db/otp")), ...(await import("@/lib/auth/otp")) }; }

  it("issues a code, stores only hashes, and a test number needs no message", async () => {
    const { requestOtp, verifyOtp } = await api(); const p = phone(1); used.push(p);
    const r = await requestOtp(p);
    expect(r).toMatchObject({ ok: true, resendInSeconds: 60, expiresInSeconds: 600 });
    expect(logs.some((l) => l.includes("[otp]"))).toBe(false); // nothing was "sent"
    const row = await db.otpChallenge.findFirstOrThrow({ where: { phoneHash: (await api()).hashPhone(p) } });
    expect(JSON.stringify(row)).not.toContain("123456"); expect(JSON.stringify(row)).not.toContain(p);
    expect(await verifyOtp(p, "123456")).toEqual({ ok: true });
  });

  it("makes you wait a minute between codes", async () => {
    const { requestOtp } = await api(); const p = phone(2); used.push(p);
    expect((await requestOtp(p)).ok).toBe(true);
    const again = await requestOtp(p);
    expect(again).toMatchObject({ ok: false, reason: "wait" });
    if (!again.ok) expect(again.retryInSeconds).toBeGreaterThan(55);
    expect(await requestOtp(p, { now: new Date(Date.now() + 61_000) })).toMatchObject({ ok: true });
  });

  it("counts wrong guesses, locks at five, and then refuses even the right code", async () => {
    const { requestOtp, verifyOtp } = await api(); const p = phone(3); used.push(p);
    await requestOtp(p);
    expect(await verifyOtp(p, "000000")).toEqual({ ok: false, reason: "wrong", attemptsLeft: 4 });
    expect(await verifyOtp(p, "111111")).toEqual({ ok: false, reason: "wrong", attemptsLeft: 3 });
    for (let i = 0; i < 2; i++) await verifyOtp(p, "222222");
    expect(await verifyOtp(p, "333333")).toEqual({ ok: false, reason: "locked" });
    expect(await verifyOtp(p, "123456")).toEqual({ ok: false, reason: "locked" });
  });

  it("expires after ten minutes", async () => {
    const { requestOtp, verifyOtp } = await api(); const p = phone(4); used.push(p);
    await requestOtp(p);
    expect(await verifyOtp(p, "123456", new Date(Date.now() + 11 * 60_000))).toEqual({ ok: false, reason: "expired" });
  });

  it("spends a code once, even when two requests race", async () => {
    const { requestOtp, verifyOtp } = await api(); const p = phone(5); used.push(p);
    await requestOtp(p);
    const [a, b] = await Promise.all([verifyOtp(p, "123456"), verifyOtp(p, "123456")]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(await verifyOtp(p, "123456")).toEqual({ ok: false, reason: "none" });
  });

  it("will not use a code for another number", async () => {
    const { requestOtp, verifyOtp } = await api(); const a = phone(6), b = phone(7); used.push(a, b);
    await requestOtp(a); await requestOtp(b);
    // both fixed codes are 123456, but each is bound to its own number and the wrong number has its own challenge
    expect(await verifyOtp(a, "123456")).toEqual({ ok: true });
    expect(await verifyOtp(a, "123456")).toEqual({ ok: false, reason: "none" });
    expect(await verifyOtp(b, "123456")).toEqual({ ok: true });
  });

  it("limits a number to six codes an hour, and an address to twenty", async () => {
    const { requestOtp } = await api(); const p = real(8); used.push(p);
    const t = Date.now();
    for (let i = 0; i < 6; i++) expect((await requestOtp(p, { now: new Date(t + i * 61_000) })).ok).toBe(true);
    expect(await requestOtp(p, { now: new Date(t + 6 * 61_000) })).toMatchObject({ ok: false, reason: "rate" });
    const ip = `iphash-${tag}`;
    for (let i = 0; i < 20; i++) { const q = phone(9) + String(i); used.push(q); await db.otpChallenge.create({ data: { phoneHash: `x${i}${tag}`, ipHash: ip, codeHash: "x", expiresAt: new Date(t + 600_000), resendAfter: new Date(t) } }); }
    expect(await requestOtp(real(9), { ipHash: ip })).toMatchObject({ ok: false, reason: "rate" });
    expect(await requestOtp(phone(9), { ipHash: ip })).toMatchObject({ ok: true }); // a test number is exempt
    await db.otpChallenge.deleteMany({ where: { ipHash: ip } });
  });

  it("sends a real code through the sender for a number outside the test range, and says so in development only", async () => {
    const { requestOtp, verifyOtp, maskPhone } = await api(); const p = real(1); used.push(p);
    logs.length = 0;
    expect((await requestOtp(p)).ok).toBe(true);
    const line = logs.find((l) => l.includes("[otp]"))!;
    expect(line).toContain(maskPhone(p)); expect(line).not.toContain(p);
    const code = line.match(/code (\d{6})$/)![1];
    expect(await verifyOtp(p, code)).toEqual({ ok: true });
  });
});
