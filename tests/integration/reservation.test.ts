import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;

run("reservation exclusion constraint (real Postgres)", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = `it-${Date.now()}`;
  let houseId = "", itemA = "", itemB = "";
  const at = (s: string) => new Date(`2027-03-${s}:00Z`);

  const rawInsert = (itemId: string, start: string, end: string) =>
    db.$executeRawUnsafe(
      `INSERT INTO "ItemReservation"(id,"itemId","bookingId",period) VALUES (gen_random_uuid(),$1::uuid,gen_random_uuid(),tstzrange($2::timestamptz,$3::timestamptz,'[)'))`,
      itemId, start, end,
    );

  beforeAll(async () => {
    const h = await db.rentalHouse.create({ data: { name: tag, address: "t", pickupLocation: "t" } });
    houseId = h.id;
    const mk = (serial: string) => db.item.create({ data: { houseId, name: tag, category: "LENS", serial, valueInrPaise: 100, dayRateInrPaise: 100, depositRuleType: "FIXED", depositRuleAmount: 100, qrCode: `${tag}-${serial}` } });
    itemA = (await mk("A")).id;
    itemB = (await mk("B")).id;
  });

  afterAll(async () => {
    await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "itemId" IN (${itemA}::uuid, ${itemB}::uuid)`;
    await db.item.deleteMany({ where: { houseId } });
    await db.rentalHouse.delete({ where: { id: houseId } });
    await db.$disconnect();
  });

  it("rejects an overlapping direct SQL insert", async () => {
    await rawInsert(itemA, "2027-03-01T09:00Z", "2027-03-03T13:00Z");
    await expect(rawInsert(itemA, "2027-03-03T12:59Z", "2027-03-05T00:00Z")).rejects.toThrow(/exclusion|23P01|item_reservation_no_overlap/i);
  });

  it("accepts a range starting exactly when the buffer ends", async () => {
    await expect(rawInsert(itemA, "2027-03-03T13:00Z", "2027-03-05T00:00Z")).resolves.toBeDefined();
  });

  it("allows the same dates on a different item", async () => {
    await expect(rawInsert(itemB, "2027-03-01T09:00Z", "2027-03-03T13:00Z")).resolves.toBeDefined();
  });

  it("rejects an empty or unbounded period", async () => {
    await expect(rawInsert(itemB, "2027-04-01T09:00Z", "2027-04-01T09:00Z")).rejects.toThrow();
    await expect(db.$executeRawUnsafe(`INSERT INTO "ItemReservation"(id,"itemId","bookingId",period) VALUES (gen_random_uuid(),$1::uuid,gen_random_uuid(),tstzrange('2027-04-01T09:00Z',NULL,'[)'))`, itemB)).rejects.toThrow();
  });

  it("reserveItems turns the violation into a plain OverlapError", async () => {
    const { reserveItems, OverlapError } = await import("@/lib/db/reservations");
    const attempt = () => db.$transaction((tx) => reserveItems(tx, { bookingId: crypto.randomUUID(), itemIds: [itemA], pickupAt: at("02T09:00"), returnAt: at("04T09:00"), bufferHours: 4 }));
    await expect(attempt()).rejects.toBeInstanceOf(OverlapError);
    await expect(attempt()).rejects.toThrow("This item was just booked for overlapping dates");
  });

  it("is all or nothing across a kit", async () => {
    const { reserveItems } = await import("@/lib/db/reservations");
    const bookingId = crypto.randomUUID();
    // itemB is free on 10 to 12 March, itemA is taken 1 to 5 March: the kit as a whole must fail and leave nothing behind.
    await expect(db.$transaction((tx) => reserveItems(tx, { bookingId, itemIds: [itemB, itemA], pickupAt: at("02T09:00"), returnAt: at("04T09:00"), bufferHours: 4 }))).rejects.toThrow();
    const left = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "ItemReservation" WHERE "bookingId" = ${bookingId}::uuid`;
    expect(Number(left[0].n)).toBe(0);
  });

  it("lets exactly one of two simultaneous approvals win", async () => {
    const { reserveItems } = await import("@/lib/db/reservations");
    const go = () => db.$transaction((tx) => reserveItems(tx, { bookingId: crypto.randomUUID(), itemIds: [itemB], pickupAt: at("20T09:00"), returnAt: at("22T09:00"), bufferHours: 4 }));
    const results = await Promise.allSettled([go(), go(), go()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(2);
  });

  it("lists reservations as periods", async () => {
    const { listReservations } = await import("@/lib/db/reservations");
    const rows = await listReservations(db, { itemIds: [itemA], from: at("01T00:00"), to: at("10T00:00") });
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0].start).toBeInstanceOf(Date);
  });
});
