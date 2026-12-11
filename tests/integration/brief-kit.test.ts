import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/services/storage", () => ({ BUCKETS: { idDocuments: "id-documents", briefs: "briefs" }, storage: { upload: async () => {}, signedUrls: async () => ({}), remove: async () => {} } }));
process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;

run("a brief becomes a kit at once, against real Postgres", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  // The house's name sorts first, so when every house covers the template equally, this one is chosen.
  const tag = `aa${Date.now().toString(36)}`;
  const phone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  let houseId = "";
  const ids: Record<string, string> = {};
  let ana: Awaited<ReturnType<typeof mkCreator>>, pending: Awaited<ReturnType<typeof mkCreator>>;

  async function mkCreator(kyc: "ACTIVE" | "PENDING", name: string) {
    return db.user.create({ data: { phone: phone(), role: "CREATOR", creator: { create: { name: `${tag} ${name}`, dob: new Date("1995-01-01"), socialHandle: `@${tag}${name}`, kycStatus: kyc } } }, include: { creator: true } });
  }
  const item = (serial: string, category: string, name: string) => db.item.create({ data: { houseId, name: `${tag} ${name}`, category, serial: `${tag}-${serial}`, valueInrPaise: 10_000_000, dayRateInrPaise: 200_000, depositRuleType: "FIXED", depositRuleAmount: 500_000, components: ["Body"], photos: [], qrCode: `QR-${tag}-${serial}` } });

  beforeAll(async () => {
    houseId = (await db.rentalHouse.create({ data: { name: `${tag} house`, address: "t", pickupLocation: "Door" } })).id;
    ids.canon = (await item("c1", "CAMERA", "Canon C70")).id;
    ids.a7s = (await item("c2", "CAMERA", "Sony A7S III")).id;
    for (const n of [1, 2]) ids[`lens${n}`] = (await item(`l${n}`, "LENS", `Lens ${n}`)).id;
    for (const n of [1, 2, 3]) ids[`light${n}`] = (await item(`k${n}`, "LIGHTING", `Light ${n}`)).id;
    ana = await mkCreator("ACTIVE", "Ana"); pending = await mkCreator("PENDING", "Pending");
  });

  afterAll(async () => {
    const creators = await db.creatorProfile.findMany({ where: { name: { startsWith: tag } }, select: { userId: true } });
    const cids = creators.map((c) => c.userId);
    const bookings = await db.booking.findMany({ where: { creatorId: { in: cids } }, select: { id: true } });
    const bids = bookings.map((b) => b.id);
    await db.bookingItem.deleteMany({ where: { bookingId: { in: bids } } });
    await db.booking.deleteMany({ where: { id: { in: bids } } });
    await db.brief.deleteMany({ where: { creatorId: { in: cids } } });
    await db.creatorProfile.deleteMany({ where: { userId: { in: cids } } });
    await db.user.deleteMany({ where: { id: { in: cids } } });
    await db.item.deleteMany({ where: { houseId } });
    await db.rentalHouse.deleteMany({ where: { id: houseId } });
    await db.$disconnect();
  });

  const as = (u: { id: string }) => db.user.findUniqueOrThrow({ where: { id: u.id }, include: { creator: true } });
  const call = async (u: { id: string }, input: { shootType: string; notes?: string; light?: string | null }) => {
    const { createBriefWithKit } = await import("@/lib/db/bookings");
    return createBriefWithKit(await as(u) as never, { shootType: input.shootType, notes: input.notes ?? "a brief", filePath: null, extracted: { light: input.light ?? null } });
  };

  it("makes the brief and a draft booking together, in one house, from the shoot type's template", async () => {
    const r = await call(ana, { shootType: "product", notes: "Two day product shoot" });
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    const booking = await db.booking.findUniqueOrThrow({ where: { id: r.bookingId }, include: { items: { include: { item: true } } } });
    expect(booking).toMatchObject({ status: "DRAFT", houseId, creatorId: ana.id, briefId: r.briefId });
    const byCat = (c: string) => booking.items.filter((l) => l.item.category === c).length;
    expect([byCat("CAMERA"), byCat("LENS"), byCat("LIGHTING")]).toEqual([1, 2, 3]); // the product template
    expect(booking.items.every((l) => l.dayRatePaise === 200_000 && l.depositPaise === 500_000)).toBe(true); // priced from the item at that moment
    const brief = await db.brief.findUniqueOrThrow({ where: { id: r.briefId } });
    expect(brief).toMatchObject({ status: "KIT_SENT", shootType: "product", notes: "Two day product shoot" });
    expect(await db.auditLog.count({ where: { entityId: r.bookingId, action: "kit.auto", actorId: ana.id } })).toBe(1);
  });

  it("reaches for the low-light camera when the brief says the light is poor", async () => {
    const r = await call(ana, { shootType: "product", light: "Low light" });
    if (!r.ok) throw new Error(r.message);
    const lines = await db.bookingItem.findMany({ where: { bookingId: r.bookingId } });
    expect(lines.map((l) => l.itemId)).toContain(ids.a7s);
    expect(lines.map((l) => l.itemId)).not.toContain(ids.canon);
  });

  it("a renter still being verified can build a kit; nobody but a renter can", async () => {
    // Only placing the order waits for the ID check (requestBooking). Building a kit and seeing prices does not.
    expect(await call(pending, { shootType: "product" })).toMatchObject({ ok: true });
    const { createBriefWithKit } = await import("@/lib/db/bookings");
    const admin = { ...(await as(ana)), role: "HOUSE_ADMIN" } as never;
    expect(await createBriefWithKit(admin, { shootType: "product", notes: "x", filePath: null, extracted: { light: null } })).toMatchObject({ ok: false });
  });

  it("leaves nothing behind when there is no kit to build", async () => {
    const before = await db.brief.count({ where: { creatorId: ana.id } });
    const r = await call(ana, { shootType: "a shoot type with no template" });
    expect(r).toMatchObject({ ok: false });
    expect(await db.brief.count({ where: { creatorId: ana.id } })).toBe(before); // no brief without a kit
  });
});
