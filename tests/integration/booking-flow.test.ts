import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/services/storage", () => ({ BUCKETS: { idDocuments: "id-documents", briefs: "briefs" }, storage: { upload: async () => {}, signedUrls: async () => ({}), remove: async () => {} } }));
process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;

run("booking flow against real Postgres", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = `bf${Date.now().toString(36)}`;
  const phone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  // Far-future dates so nothing else in the database can collide.
  const FUT = (day: number) => `2031-03-${String(day).padStart(2, "0")}`;

  type U = Awaited<ReturnType<typeof mkUser>>;
  let houseA = "", houseB = "", itemA1 = "", itemA2 = "", itemB1 = "";
  let ops: U, adminA: U, adminB: U, ana: U, ben: U, cara: U, pending: U;

  async function mkUser(role: "OPS" | "HOUSE_ADMIN" | "CREATOR", opts: { houseId?: string; kyc?: "ACTIVE" | "PENDING"; name?: string } = {}) {
    const u = await db.user.create({
      data: { phone: phone(), role, houseId: opts.houseId ?? null, ...(role === "CREATOR" ? { creator: { create: { name: `${tag} ${opts.name ?? "Creator"}`, dob: new Date("1995-01-01"), socialHandle: "@t", kycStatus: opts.kyc ?? "ACTIVE" } } } : {}) },
      include: { creator: true },
    });
    return u;
  }
  const refresh = (u: U) => db.user.findUniqueOrThrow({ where: { id: u.id }, include: { creator: true } });

  beforeAll(async () => {
    houseA = (await db.rentalHouse.create({ data: { name: `${tag} A`, address: "t", pickupLocation: "Door A", bufferHours: 4 } })).id;
    houseB = (await db.rentalHouse.create({ data: { name: `${tag} B`, address: "t", pickupLocation: "Door B" } })).id;
    const mk = (houseId: string, serial: string, category: string) => db.item.create({ data: { houseId, name: `${tag} ${serial}`, category, serial, valueInrPaise: 10000000, dayRateInrPaise: 200000, depositRuleType: "PERCENT_OF_VALUE", depositRuleAmount: 25, components: ["x"], photos: [], qrCode: `${tag}-${serial}` } });
    itemA1 = (await mk(houseA, "A1", "LENS")).id; itemA2 = (await mk(houseA, "A2", "LIGHTING")).id; itemB1 = (await mk(houseB, "B1", "LENS")).id;
    ops = await mkUser("OPS"); adminA = await mkUser("HOUSE_ADMIN", { houseId: houseA }); adminB = await mkUser("HOUSE_ADMIN", { houseId: houseB });
    ana = await mkUser("CREATOR", { name: "Ana" }); ben = await mkUser("CREATOR", { name: "Ben" }); cara = await mkUser("CREATOR", { name: "Cara" });
    pending = await mkUser("CREATOR", { kyc: "PENDING", name: "Pending" });
  });

  afterAll(async () => {
    const bookings = await db.booking.findMany({ where: { houseId: { in: [houseA, houseB] } }, select: { id: true } });
    const ids = bookings.map((b) => b.id);
    await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ANY(${ids}::uuid[])`;
    await db.bookingItem.deleteMany({ where: { bookingId: { in: ids } } });
    await db.booking.deleteMany({ where: { id: { in: ids } } });
    const creators = await db.creatorProfile.findMany({ where: { name: { startsWith: tag } }, select: { userId: true } });
    const cids = creators.map((c) => c.userId);
    await db.notification.deleteMany({ where: { OR: [{ userId: { in: [...cids, ops?.id, adminA?.id, adminB?.id].filter(Boolean) as string[] } }] } });
    await db.brief.deleteMany({ where: { creatorId: { in: cids } } });
    await db.creatorProfile.deleteMany({ where: { userId: { in: cids } } });
    await db.item.deleteMany({ where: { houseId: { in: [houseA, houseB] } } });
    await db.user.deleteMany({ where: { OR: [{ id: { in: cids } }, { houseId: { in: [houseA, houseB] } }, { id: ops?.id }] } });
    await db.rentalHouse.deleteMany({ where: { id: { in: [houseA, houseB] } } });
    await db.$disconnect();
  });

  // Each helper makes a brief, sends a kit and returns the draft booking id.
  async function kitFor(creator: U, itemIds: string[], house = houseA) {
    const { createBrief } = await import("@/lib/db/creators");
    const { sendKit } = await import("@/lib/db/bookings");
    const b = await createBrief(await refresh(creator), { shootType: "product", notes: null }, null);
    if (!b.ok) throw new Error(b.message);
    const k = await sendKit(await refresh(ops), { briefId: b.briefId, houseId: house, itemIds });
    if (!k.ok) throw new Error(k.message);
    return k.bookingId;
  }
  async function submit(creator: U, bookingId: string, from: string, to: string) {
    const { requestBooking } = await import("@/lib/db/bookings");
    return requestBooking(await refresh(creator), { bookingId, pickupKey: from, returnKey: to, fundingMode: "AGENCY" });
  }

  it("a pending creator cannot start a shoot or request a booking; ops activation unlocks it", async () => {
    const { createBrief, decideKyc } = await import("@/lib/db/creators");
    const { requestBooking } = await import("@/lib/db/bookings");
    const r = await createBrief(await refresh(pending), { shootType: "product", notes: null }, null);
    expect(r).toEqual({ ok: false, message: "Your account is under review. You can book once we have checked your ID." });
    expect(await requestBooking(await refresh(pending), { bookingId: crypto.randomUUID(), pickupKey: FUT(1), returnKey: FUT(2), fundingMode: "AGENCY" })).toMatchObject({ ok: false, message: expect.stringContaining("under review") });

    // only ops can decide, and only once
    expect(await decideKyc(await refresh(ana), pending.id, "ACTIVE")).toMatchObject({ ok: false });
    expect((await db.creatorProfile.findUniqueOrThrow({ where: { userId: pending.id } })).kycStatus).toBe("PENDING");
    expect(await decideKyc(await refresh(ops), pending.id, "ACTIVE")).toEqual({ ok: true });
    expect(await decideKyc(await refresh(ops), pending.id, "ACTIVE")).toMatchObject({ ok: false, message: "That account has already been reviewed." });
    expect(await createBrief(await refresh(pending), { shootType: "product", notes: null }, null)).toMatchObject({ ok: true });
    expect(await db.auditLog.count({ where: { entityId: pending.id, action: "kyc.activate" } })).toBe(1);
  });

  it("only ops sends a kit, once, with rates and deposits snapshotted", async () => {
    const { createBrief } = await import("@/lib/db/creators");
    const { sendKit } = await import("@/lib/db/bookings");
    const b = await createBrief(await refresh(ana), { shootType: "product", notes: null }, null);
    if (!b.ok) throw new Error("brief");
    expect(await sendKit(await refresh(adminA), { briefId: b.briefId, houseId: houseA, itemIds: [itemA1] })).toMatchObject({ ok: false });
    expect(await sendKit(await refresh(ops), { briefId: b.briefId, houseId: houseA, itemIds: [] })).toMatchObject({ ok: false });
    expect(await sendKit(await refresh(ops), { briefId: b.briefId, houseId: houseA, itemIds: [itemB1] })).toMatchObject({ ok: false }); // other house's item
    const sent = await sendKit(await refresh(ops), { briefId: b.briefId, houseId: houseA, itemIds: [itemA1, itemA2] });
    expect(sent.ok).toBe(true);
    expect(await sendKit(await refresh(ops), { briefId: b.briefId, houseId: houseA, itemIds: [itemA1] })).toEqual({ ok: false, message: "This brief already has a kit." });
    if (!sent.ok) return;
    const booking = await db.booking.findUniqueOrThrow({ where: { id: sent.bookingId }, include: { items: true } });
    expect(booking).toMatchObject({ status: "DRAFT", creatorId: ana.id, pickupAt: null, returnAt: null });
    expect(booking.items.map((l) => l.depositPaise)).toEqual([2500000, 2500000]); // 25% of ₹1,00,000
    expect((await db.brief.findUniqueOrThrow({ where: { id: b.briefId } })).status).toBe("KIT_SENT");
  });

  it("creators only see and change their own kit", async () => {
    const { getCreatorShoot, updateKit } = await import("@/lib/db/bookings");
    const id = await kitFor(ana, [itemA1, itemA2]);
    const brief = await db.brief.findFirstOrThrow({ where: { bookings: { some: { id } } } });
    expect(await getCreatorShoot(ben.id, brief.id)).toBeNull();
    expect(await updateKit(await refresh(ben), id, [itemA1])).toEqual({ ok: false, message: "We could not find that booking." });

    const mine = await refresh(ana);
    expect(await updateKit(mine, id, [])).toMatchObject({ ok: false });                       // cannot empty the kit
    expect(await updateKit(mine, id, [itemA1, itemB1])).toMatchObject({ ok: false });         // other house
    expect(await updateKit(mine, id, [itemA1])).toEqual({ ok: true });                         // remove one
    expect((await db.bookingItem.findMany({ where: { bookingId: id } })).map((l) => l.itemId)).toEqual([itemA1]);
    expect(await updateKit(mine, id, [itemA1, itemA2])).toEqual({ ok: true });                 // add it back, snapshot taken
    expect(await db.bookingItem.count({ where: { bookingId: id } })).toBe(2);
  });

  it("validates dates, then moves DRAFT to PENDING_APPROVAL with an audit entry", async () => {
    const id = await kitFor(ben, [itemA1]);
    expect(await submit(ben, id, FUT(10), FUT(10))).toEqual({ ok: false, message: "The return date needs to be after the pickup date." });
    expect(await submit(ben, id, FUT(12), FUT(10))).toMatchObject({ ok: false });
    expect(await submit(ben, id, "2020-01-01", "2020-01-03")).toEqual({ ok: false, message: "The pickup date cannot be in the past." });
    expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe("DRAFT");

    expect(await submit(ben, id, FUT(10), FUT(12))).toMatchObject({ ok: true });
    const b = await db.booking.findUniqueOrThrow({ where: { id } });
    expect(b).toMatchObject({ status: "PENDING_APPROVAL", fundingMode: "AGENCY" });
    expect(b.pickupAt!.toISOString()).toBe("2031-03-10T04:30:00.000Z"); // 10:00 IST
    expect(b.returnAt!.toISOString()).toBe("2031-03-12T04:30:00.000Z");
    const audit = await db.auditLog.findFirstOrThrow({ where: { entityId: id, action: "booking.submit" } });
    expect(audit).toMatchObject({ actorId: ben.id, before: { status: "DRAFT" }, after: expect.objectContaining({ status: "PENDING_APPROVAL" }) });
    // no reservation yet: they are created only on approval
    expect(await db.$queryRaw`SELECT 1 FROM "ItemReservation" WHERE "bookingId" = ${id}::uuid`).toHaveLength(0);
    // a second submit is an illegal move
    expect(await submit(ben, id, FUT(10), FUT(12))).toEqual({ ok: false, message: "This booking is waiting for approval, so it cannot be submitted now." });
  });

  it("acceptance 2: the second approval of an overlapping request fails cleanly", async () => {
    const { approveBooking, listInbox, requestBooking } = await import("@/lib/db/bookings");
    const first = await kitFor(ana, [itemA2]);
    const second = await kitFor(cara, [itemA2]);
    expect(await submit(ana, first, FUT(20), FUT(22))).toMatchObject({ ok: true });
    expect(await submit(cara, second, FUT(21), FUT(23))).toMatchObject({ ok: true }); // allowed: nothing is reserved yet

    expect(await approveBooking(await refresh(adminA), first, { kind: "all" })).toMatchObject({ ok: true, status: "APPROVED" });
    const lost = await approveBooking(await refresh(adminA), second, { kind: "all" });
    expect(lost).toEqual({ ok: false, message: "This item was just booked for overlapping dates" });

    const s = await db.booking.findUniqueOrThrow({ where: { id: second }, include: { items: true } });
    expect(s.status).toBe("PENDING_APPROVAL");                  // untouched, still actionable
    expect(s.items.every((l) => l.lineStatus === "REQUESTED")).toBe(true);
    expect(await db.$queryRaw`SELECT 1 FROM "ItemReservation" WHERE "bookingId" = ${second}::uuid`).toHaveLength(0);
    expect(await db.auditLog.count({ where: { entityId: second, action: "booking.approve" } })).toBe(0);

    // the house now sees the conflict next to the item
    const inbox = await listInbox(houseA);
    const row = inbox.find((r) => r.id === second)!;
    expect(row.lines[0].availability).toEqual({ available: false, message: "This item is already booked for those dates." });

    // and a new request for those dates is turned away early, with the item named
    const late = await kitFor(ben, [itemA2]);
    const r = await requestBooking(await refresh(ben), { bookingId: late, pickupKey: FUT(21), returnKey: FUT(22), fundingMode: "CREATOR" });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("already booked for those dates") });
  });

  it("buffer after return: a request starting inside the 4 h buffer is refused, one after it is fine", async () => {
    const { approveBooking, requestBooking } = await import("@/lib/db/bookings");
    const a = await kitFor(ana, [itemA1]);
    expect(await submit(ana, a, FUT(5), FUT(6))).toMatchObject({ ok: true });
    expect(await approveBooking(await refresh(adminA), a, { kind: "all" })).toMatchObject({ ok: true });
    // returns 6th 10:00, held until 14:00. A pickup on the 6th is at 10:00, inside the buffer.
    const b = await kitFor(cara, [itemA1]);
    expect(await requestBooking(await refresh(cara), { bookingId: b, pickupKey: FUT(6), returnKey: FUT(7), fundingMode: "AGENCY" })).toMatchObject({ ok: false });
    // the 7th is clear
    expect(await requestBooking(await refresh(cara), { bookingId: b, pickupKey: FUT(7), returnKey: FUT(8), fundingMode: "AGENCY" })).toMatchObject({ ok: true });
  });

  it("partial approval: reserves only approved items and stores the quote", async () => {
    const { approveBooking } = await import("@/lib/db/bookings");
    const id = await kitFor(ana, [itemA1, itemA2]);
    expect(await submit(ana, id, FUT(26), FUT(28))).toMatchObject({ ok: true });
    const lines = await db.bookingItem.findMany({ where: { bookingId: id } });
    const keep = lines.find((l) => l.itemId === itemA1)!;

    const admin = await refresh(adminA);
    expect(await approveBooking(admin, id, { kind: "partial", approvedLineIds: [], quotePaise: 100 })).toMatchObject({ ok: false });
    expect(await approveBooking(admin, id, { kind: "partial", approvedLineIds: [keep.id], quotePaise: 0 })).toMatchObject({ ok: false });
    expect(await approveBooking(admin, id, { kind: "partial", approvedLineIds: [keep.id], quotePaise: 350000 })).toEqual({ ok: true, status: "APPROVED", quotePaise: 350000 });

    const after = await db.booking.findUniqueOrThrow({ where: { id }, include: { items: true } });
    expect(after).toMatchObject({ status: "APPROVED", quotePaise: 350000 });
    expect(after.items.find((l) => l.itemId === itemA1)!.lineStatus).toBe("APPROVED");
    expect(after.items.find((l) => l.itemId === itemA2)!.lineStatus).toBe("REJECTED");
    const res = await db.$queryRaw<{ itemId: string }[]>`SELECT "itemId" FROM "ItemReservation" WHERE "bookingId" = ${id}::uuid`;
    expect(res.map((r) => r.itemId)).toEqual([itemA1]);
    expect(await db.auditLog.findFirstOrThrow({ where: { entityId: id, action: "booking.approve" } })).toMatchObject({ after: expect.objectContaining({ partial: true, approvedItems: 1, of: 2, quotePaise: 350000 }) });
  });

  it("rejecting needs a reason, frees nothing, and records why", async () => {
    const { rejectBooking } = await import("@/lib/db/bookings");
    const id = await kitFor(ben, [itemA2]);
    expect(await submit(ben, id, FUT(15), FUT(16))).toMatchObject({ ok: true });
    const admin = await refresh(adminA);
    expect(await rejectBooking(admin, id, "   ")).toEqual({ ok: false, message: "Add a reason so the creator knows what happened." });
    expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe("PENDING_APPROVAL");
    expect(await rejectBooking(admin, id, "Booked for another shoot")).toEqual({ ok: true });
    expect(await db.booking.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "REJECTED", rejectionReason: "Booked for another shoot" });
    expect(await rejectBooking(admin, id, "again")).toMatchObject({ ok: false }); // already decided
  });

  it("another house cannot approve or reject, and a creator cannot approve", async () => {
    const { approveBooking, rejectBooking } = await import("@/lib/db/bookings");
    const id = await kitFor(ana, [itemA1]);
    expect(await submit(ana, id, FUT(1), FUT(2))).toMatchObject({ ok: true });
    expect(await approveBooking(await refresh(adminB), id, { kind: "all" })).toEqual({ ok: false, message: "We could not find that request." });
    expect(await rejectBooking(await refresh(adminB), id, "nope nope")).toEqual({ ok: false, message: "We could not find that request." });
    expect(await approveBooking(await refresh(ana) as never, id, { kind: "all" })).toEqual({ ok: false, message: "You do not have access to do that." });
    expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe("PENDING_APPROVAL");
  });

  it("two simultaneous approvals of one request: one wins, the other fails without damage", async () => {
    const { approveBooking } = await import("@/lib/db/bookings");
    const id = await kitFor(cara, [itemA2]);
    expect(await submit(cara, id, FUT(18), FUT(19))).toMatchObject({ ok: true });
    const admin = await refresh(adminA);
    const results = await Promise.all([approveBooking(admin, id, { kind: "all" }), approveBooking(admin, id, { kind: "all" })]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toHaveLength(1);
    expect(await db.$queryRaw`SELECT 1 FROM "ItemReservation" WHERE "bookingId" = ${id}::uuid`).toHaveLength(1);
    expect(await db.auditLog.count({ where: { entityId: id, action: "booking.approve" } })).toBe(1);
  });
});
