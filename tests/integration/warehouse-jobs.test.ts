import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";
process.env.GEAR_STORAGE = "local";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;

run("the warehouse's jobs, scans and substitutions against real Postgres", () => {
  process.env.DATABASE_URL = url;
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = `wj${Date.now().toString(36)}`;
  const phone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  let houseId = "", otherHouseId = "", bookingId = "", jobId = "";
  const ids: Record<string, string> = {};
  const codes: Record<string, string> = {};
  type U = Awaited<ReturnType<typeof mk>>;
  let staff: U, admin: U, ana: U, ben: U, otherStaff: U;
  const jobs = () => import("@/lib/db/jobs");

  async function mk(role: "HOUSE_ADMIN" | "CREATOR" | "WAREHOUSE", o: { houseId?: string; name?: string } = {}) {
    return db.user.create({ data: { phone: phone(), role, houseId: o.houseId ?? null, ...(role === "CREATOR" ? { creator: { create: { name: `${tag} ${o.name ?? "Renter"}`, dob: new Date("1995-01-01"), socialHandle: `@${tag}${o.name ?? "r"}`, kycStatus: "ACTIVE" } } } : {}) }, include: { creator: true } });
  }
  const item = async (key: string, name: string, category: string, o: { modelKey?: string; bin?: string; status?: "AVAILABLE" | "UNDER_REPAIR"; rate?: number; house?: string } = {}) => {
    const qr = `${tag}-${key}`.toUpperCase();
    const i = await db.item.create({ data: { houseId: o.house ?? houseId, name: `${tag} ${name}`, category, serial: `${tag}-${key}`, modelKey: o.modelKey ?? null, bin: o.bin ?? null, status: o.status ?? "AVAILABLE", valueInrPaise: 10_000_000, dayRateInrPaise: o.rate ?? 100_000, depositRuleType: "FIXED", depositRuleAmount: 1_000_000, components: [], photos: [], qrCode: qr } });
    ids[key] = i.id; codes[key] = qr; return i;
  };
  const pickup = new Date(Date.now() + 3 * 3_600_000), ret = new Date(pickup.getTime() + 2 * 86_400_000);
  async function funded(code: string, creatorId: string, itemKeys: string[]) {
    const b = await db.booking.create({ data: { code, creatorId, houseId, status: "FUNDED", pickupAt: pickup, returnAt: ret, quotePaise: 500_000, items: { create: itemKeys.map((k) => ({ itemId: ids[k], dayRatePaise: 100_000, depositPaise: 1_000_000, lineStatus: "APPROVED" as const })) } } });
    for (const k of itemKeys) await db.$executeRaw`INSERT INTO "ItemReservation" ("id","itemId","bookingId",period) VALUES (gen_random_uuid(), ${ids[k]}::uuid, ${b.id}::uuid, tstzrange(${pickup}::timestamptz, ${new Date(ret.getTime() + 4 * 3_600_000)}::timestamptz, '[)'))`;
    return b;
  }
  const notifs = (userId: string, type: string) => db.notification.findMany({ where: { userId, channel: "IN_APP", type }, orderBy: { createdAt: "asc" } });

  beforeAll(async () => {
    houseId = (await db.rentalHouse.create({ data: { name: `${tag} house`, address: "t", pickupLocation: "Door 1", opensAt: 0, closesAt: 1440 } })).id;
    otherHouseId = (await db.rentalHouse.create({ data: { name: `${tag} other`, address: "t", pickupLocation: "Door 2" } })).id;
    staff = await mk("WAREHOUSE", { houseId }); admin = await mk("HOUSE_ADMIN", { houseId }); otherStaff = await mk("WAREHOUSE", { houseId: otherHouseId });
    ana = await mk("CREATOR", { name: "Ana" }); ben = await mk("CREATOR", { name: "Ben" });
    await item("a", "Light A", "LIGHTING", { modelKey: `${tag}-light`, bin: "A1-01", rate: 200_000 });
    await item("b", "Lens B", "LENS", { bin: "B2-02" });
    await item("c", "Camera C", "CAMERA", { bin: "C3-03" });
    await item("a2", "Light A twin", "LIGHTING", { modelKey: `${tag}-light`, bin: "A1-02", rate: 200_000 });
    await item("amaran", "Amaran light", "LIGHTING", { modelKey: `${tag}-amaran`, bin: "A2-01", rate: 80_000 });
    await item("rep", "Broken lens", "LENS", { status: "UNDER_REPAIR" });
    await item("bens", "Ben's lens", "LENS");
    await item("far", "Far away lens", "LENS", { house: otherHouseId });
    bookingId = (await funded(`${tag}-A`.toUpperCase(), ana.id, ["a", "b", "c"])).id;
    await funded(`${tag}-B`.toUpperCase(), ben.id, ["bens"]);
  });
  afterAll(async () => {
    const bs = await db.booking.findMany({ where: { houseId }, select: { id: true } }); const bids = bs.map((b) => b.id);
    const js = await db.job.findMany({ where: { bookingId: { in: bids } }, select: { id: true } }); const jids = js.map((j) => j.id);
    const lines = await db.bookingItem.findMany({ where: { bookingId: { in: bids } }, select: { id: true } });
    await db.substitution.deleteMany({ where: { bookingItemId: { in: lines.map((l) => l.id) } } });
    await db.pickScan.deleteMany({ where: { jobId: { in: jids } } }); await db.jobEvent.deleteMany({ where: { jobId: { in: jids } } }); await db.job.deleteMany({ where: { id: { in: jids } } });
    await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ANY(${bids}::uuid[])`;
    await db.bookingItem.deleteMany({ where: { bookingId: { in: bids } } }); await db.booking.deleteMany({ where: { id: { in: bids } } });
    const uids = [staff, admin, ana, ben, otherStaff].filter(Boolean).map((u) => u.id);
    await db.notification.deleteMany({ where: { userId: { in: uids } } }); await db.creatorProfile.deleteMany({ where: { userId: { in: [ana?.id, ben?.id].filter(Boolean) as string[] } } });
    await db.item.deleteMany({ where: { houseId: { in: [houseId, otherHouseId] } } }); await db.user.deleteMany({ where: { id: { in: uids } } });
    await db.rentalHouse.deleteMany({ where: { id: { in: [houseId, otherHouseId] } } }); await db.$disconnect();
  });

  it("makes one pick job per funded order, and never a second", async () => {
    const { syncJobs, listJobs } = await jobs();
    await syncJobs(db, bookingId); await syncJobs(db, bookingId);
    const j = await db.job.findMany({ where: { bookingId } }); expect(j.map((x) => [x.type, x.status])).toEqual([["PICK", "OPEN"]]); jobId = j[0].id;
    const cards = await listJobs(staff as never); const mine = cards.find((c) => c.id === jobId)!;
    expect(mine).toMatchObject({ type: "PICK", renter: expect.stringContaining("Ana"), claim: "NONE", progress: null }); expect(mine.thumbs).toHaveLength(3);
  });

  it("keeps another house's jobs out of sight and out of reach", async () => {
    const { listJobs, jobBrief, scanPick, claimJob } = await jobs();
    expect((await listJobs(otherStaff as never)).find((c) => c.id === jobId)).toBeUndefined();
    expect(await jobBrief(otherStaff as never, jobId)).toBeNull();
    expect((await scanPick(otherStaff as never, { jobId, code: codes.a })).ok).toBe(false);
    expect((await claimJob(otherStaff as never, jobId)).ok).toBe(false);
    expect((await claimJob(ana as never, jobId)).ok).toBe(false); // a renter is not staff
  });

  it("explains each refusal: wrong order, not in the system, under repair, another house", async () => {
    const { scanPick } = await jobs();
    expect(await scanPick(staff as never, { jobId, code: codes.bens })).toMatchObject({ ok: false, code: "WRONG_ORDER", message: expect.stringMatching(/^BELONGS TO .+ · PICKUP \d+ [A-Z]{3}$/) });
    expect(await scanPick(staff as never, { jobId, code: "NOPE-NOT-A-LABEL" })).toMatchObject({ ok: false, code: "UNKNOWN_LABEL" });
    expect(await scanPick(staff as never, { jobId, code: codes.rep })).toMatchObject({ ok: false, code: "UNDER_REPAIR" });
    expect(await scanPick(staff as never, { jobId, code: codes.far })).toMatchObject({ ok: false, code: "OTHER_HOUSE_ITEM" });
  });

  it("picks item by item: the customer's packing counter moves each time, a repeat is refused, and the last scan makes the order READY", async () => {
    const { scanPick, listJobs } = await jobs();
    const v0 = await db.liveVersion.findUnique({ where: { scope: `user:${ana.id}` } });
    const r1 = await scanPick(staff as never, { jobId, code: codes.b });
    expect(r1).toMatchObject({ ok: true, done: 1, total: 3, completed: false }); if (r1.ok) expect(r1.item.bin).toBe("B2-02");
    expect((await db.liveVersion.findUnique({ where: { scope: `user:${ana.id}` } }))!.version).toBeGreaterThan(v0?.version ?? 0);
    expect(await scanPick(staff as never, { jobId, code: codes.b })).toMatchObject({ ok: false, code: "ALREADY_SCANNED" });
    expect((await listJobs(staff as never)).find((c) => c.id === jobId)).toMatchObject({ status: "IN_PROGRESS", progress: { done: 1, total: 3 }, claim: "MINE" });
    await scanPick(staff as never, { jobId, code: codes.c });
    expect((await notifs(ana.id, "PACKING_PROGRESS")).map((n) => (n.payload as { done: number }).done)).toEqual([1, 2]);
    const last = await scanPick(staff as never, { jobId, code: codes.a });
    expect(last).toMatchObject({ ok: true, done: 3, completed: true, next: null });
    const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId } }); expect(b.packedAt).not.toBeNull(); expect(b.status).toBe("FUNDED"); // READY is derived, not a new state
    expect((await db.job.findUniqueOrThrow({ where: { id: jobId } })).status).toBe("DONE");
    expect(await notifs(ana.id, "ORDER_READY")).toHaveLength(1);
    const ho = await db.job.findFirstOrThrow({ where: { bookingId, type: "HANDOVER" } }); expect(ho.status).toBe("WAITING");
  });

  it("holds the handover until the customer has chosen a slot, then gives them a pickup code", async () => {
    const { pickupBlock } = await import("@/lib/db/handovers");
    const { slotOffer, confirmPickupSlot, listJobs } = await jobs();
    expect(await pickupBlock(bookingId)).toBe("WAITING FOR CUSTOMER · PICKUP SLOT");
    const code = (await db.booking.findUniqueOrThrow({ where: { id: bookingId } })).code;
    expect((await listJobs(staff as never)).find((c) => c.type === "HANDOVER" && c.code === code)?.waiting).toBe("WAITING FOR CUSTOMER · PICKUP SLOT");
    expect((await confirmPickupSlot(ben as never, bookingId, new Date().toISOString())).ok).toBe(false); // not their order
    const offer = await slotOffer(ana as never, bookingId); expect(offer?.slots.length).toBeGreaterThan(0);
    expect(await slotOffer(ben as never, bookingId)).toBeNull();
    expect((await confirmPickupSlot(ana as never, bookingId, new Date(Date.parse(offer!.slots[0]) + 60_000).toISOString())).ok).toBe(false); // off the 15-minute grid
    const ok = await confirmPickupSlot(ana as never, bookingId, offer!.slots[0]);
    expect(ok).toMatchObject({ ok: true, code: expect.stringMatching(/^[A-HJ-NP-Z2-9]{6}$/) });
    expect(await pickupBlock(bookingId)).toBeNull();
    expect((await db.job.findFirstOrThrow({ where: { bookingId, type: "HANDOVER" } })).status).toBe("OPEN");
    expect((await db.booking.findUniqueOrThrow({ where: { id: bookingId } })).pickupSlot?.toISOString()).toBe(offer!.slots[0]);
  });

  describe("substitutions and problems on a second order", () => {
    let b2 = "", j2 = "", subId = "";
    beforeAll(async () => {
      const { syncJobs } = await jobs();
      b2 = (await funded(`${tag}-C`.toUpperCase(), ben.id, ["a2"])).id;
      await syncJobs(db, b2); j2 = (await db.job.findFirstOrThrow({ where: { bookingId: b2, type: "PICK" } })).id;
    });

    it("lets a free unit of the same model stand in on the spot, moving the reservation", async () => {
      const { scanPick, swapSameModel } = await jobs();
      // The order names the twin; scanning the first light (not booked here, same model) is offered as a swap.
      const r = await scanPick(staff as never, { jobId: j2, code: codes.a });
      // codes.a is booked on Ana's order, so this is WRONG_ORDER; use a free same-model unit instead
      expect(r).toMatchObject({ ok: false, code: "WRONG_ORDER" });
      const free = await item("a3", "Light A third", "LIGHTING", { modelKey: `${tag}-light`, bin: "A1-03", rate: 200_000 });
      const nope = await scanPick(staff as never, { jobId: j2, code: codes.a3 });
      expect(nope).toMatchObject({ ok: false, code: "NOT_IN_ORDER" }); expect((nope as { sameModelLineId?: string }).sameModelLineId).toBeTruthy();
      const line = (await db.bookingItem.findFirstOrThrow({ where: { bookingId: b2 } }));
      const swapped = await swapSameModel(staff as never, { jobId: j2, code: codes.a3, lineId: line.id });
      expect(swapped).toMatchObject({ ok: true, substituted: true, completed: true });
      expect((await db.bookingItem.findUniqueOrThrow({ where: { id: line.id } })).itemId).toBe(free.id);
      const res = await db.$queryRaw<{ itemId: string }[]>`SELECT "itemId" FROM "ItemReservation" WHERE "bookingId" = ${b2}::uuid`; expect(res.map((x) => x.itemId)).toEqual([free.id]);
    });

    it("sends a different model through the house and then the customer, and applies it only when both agree", async () => {
      const { syncJobs, scanPick, proposeSubstitution, decideSubstitution } = await jobs();
      await item("x1", "Spare cam", "CAMERA", { bin: "X1" });
      const order = await funded(`${tag}-E`.toUpperCase(), ana.id, ["x1"]);
      await syncJobs(db, order.id); const j = await db.job.findFirstOrThrow({ where: { bookingId: order.id, type: "PICK" } });
      const line = await db.bookingItem.findFirstOrThrow({ where: { bookingId: order.id } });
      const cheaper = await item("cheap", "Cheaper cam", "CAMERA", { bin: "X2", rate: 40_000 });
      const sc = await scanPick(staff as never, { jobId: j.id, code: codes.cheap });
      expect(sc).toMatchObject({ ok: false, code: "NOT_IN_ORDER", canPropose: true });
      const p = await proposeSubstitution(staff as never, { jobId: j.id, code: codes.cheap, lineId: line.id }); expect(p.ok).toBe(true); if (p.ok) subId = p.id;
      expect(await proposeSubstitution(staff as never, { jobId: j.id, code: codes.cheap, lineId: line.id })).toMatchObject({ ok: false }); // one open change per item
      const s = await db.substitution.findUniqueOrThrow({ where: { id: subId } });
      expect(s).toMatchObject({ status: "PROPOSED", priceDiffPaise: (40_000 - 100_000) * 2, depositDiffPaise: 0 });
      expect((await notifs(admin.id, "SUBSTITUTION_FOR_APPROVAL")).length).toBe(1);
      expect(await scanPick(staff as never, { jobId: j.id, code: codes.x1 })).toMatchObject({ ok: false, code: "SUBSTITUTE_WAITING" });
      expect((await decideSubstitution(ana as never, subId, "ACCEPT")).ok).toBe(false);   // the customer cannot skip the house
      expect((await decideSubstitution(ben as never, subId, "DECLINE")).ok).toBe(false);  // and nobody else's customer can answer
      expect((await decideSubstitution(staff as never, subId, "APPROVE")).ok).toBe(false); // warehouse staff cannot approve
      expect((await decideSubstitution(admin as never, subId, "APPROVE")).ok).toBe(true);
      expect((await notifs(ana.id, "SUBSTITUTION_OFFER")).length).toBe(1);
      expect((await db.bookingItem.findUniqueOrThrow({ where: { id: line.id } })).itemId).toBe(ids.x1); // nothing changed yet
      expect((await decideSubstitution(ana as never, subId, "ACCEPT")).ok).toBe(true);
      expect((await decideSubstitution(ana as never, subId, "ACCEPT")).ok).toBe(false); // answered once
      const after = await db.bookingItem.findUniqueOrThrow({ where: { id: line.id } });
      expect(after.itemId).toBe(cheaper.id); expect(after.dayRatePaise).toBe(40_000);
      expect((await db.booking.findUniqueOrThrow({ where: { id: order.id } })).quotePaise).toBe(500_000 + (40_000 - 100_000) * 2);
      expect(await scanPick(staff as never, { jobId: j.id, code: codes.cheap })).toMatchObject({ ok: true, completed: true });
    });

    it("alerts the house when the customer declines", async () => {
      const { syncJobs, proposeSubstitution, decideSubstitution } = await jobs();
      await item("y1", "Other cam", "CAMERA"); await item("y2", "Offer cam", "CAMERA");
      const order = await funded(`${tag}-F`.toUpperCase(), ana.id, ["y1"]); await syncJobs(db, order.id);
      const j = await db.job.findFirstOrThrow({ where: { bookingId: order.id, type: "PICK" } }); const line = await db.bookingItem.findFirstOrThrow({ where: { bookingId: order.id } });
      const p = await proposeSubstitution(staff as never, { jobId: j.id, code: codes.y2, lineId: line.id }); if (!p.ok) throw new Error(p.message);
      await decideSubstitution(admin as never, p.id, "APPROVE");
      const before = (await notifs(admin.id, "SUBSTITUTION_DECLINED")).length;
      expect((await decideSubstitution(ana as never, p.id, "DECLINE")).ok).toBe(true);
      expect((await notifs(admin.id, "SUBSTITUTION_DECLINED")).length).toBe(before + 1);
      expect((await db.bookingItem.findUniqueOrThrow({ where: { id: line.id } })).itemId).toBe(ids.y1);
    });

    it("blocks a job when a problem is reported, alerts the house, and lets only the house unblock it", async () => {
      const { syncJobs, reportProblem, resolveProblem, scanPick } = await jobs();
      await item("z1", "Problem lens", "LENS");
      const order = await funded(`${tag}-G`.toUpperCase(), ana.id, ["z1"]); await syncJobs(db, order.id);
      const j = await db.job.findFirstOrThrow({ where: { bookingId: order.id, type: "PICK" } });
      expect((await reportProblem(otherStaff as never, { jobId: j.id, kind: "MISSING", note: "" })).ok).toBe(false);
      const before = (await notifs(admin.id, "JOB_PROBLEM")).length;
      expect((await reportProblem(staff as never, { jobId: j.id, kind: "MISSING", note: "Not in bin Z1" })).ok).toBe(true);
      expect((await db.job.findUniqueOrThrow({ where: { id: j.id } })).status).toBe("BLOCKED");
      expect((await notifs(admin.id, "JOB_PROBLEM")).length).toBe(before + 1);
      expect(await scanPick(staff as never, { jobId: j.id, code: codes.z1 })).toMatchObject({ ok: false, code: "JOB_BLOCKED" });
      expect((await resolveProblem(staff as never, j.id, "")).ok).toBe(false);
      expect((await resolveProblem(admin as never, j.id, "Found it on the next shelf")).ok).toBe(true);
      expect(await scanPick(staff as never, { jobId: j.id, code: codes.z1 })).toMatchObject({ ok: true, completed: true });
    });
  });

  it("writes a timeline of every scan and tells the person what is next, and the summary names who was told", async () => {
    const { jobSummary, historyToday } = await jobs();
    const s = await jobSummary(staff as never, jobId);
    expect(s!.scans.map((x) => x.bin)).toEqual(["B2-02", "C3-03", "A1-01"]); expect(s!.notifiedAt).not.toBeNull();
    const h = await historyToday(staff as never); const mine = h.find((x) => x.id === jobId)!;
    expect(mine.timeline.map((t) => t.text)).toEqual(expect.arrayContaining([expect.stringContaining("Scanned"), "Job finished", expect.stringContaining("Customer notified")]));
  });
});
