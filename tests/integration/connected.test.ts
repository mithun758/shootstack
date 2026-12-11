import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/services/storage", () => ({ BUCKETS: { idDocuments: "id-documents", briefs: "briefs" }, storage: { upload: async () => {}, signedUrls: async () => ({}), remove: async () => {} } }));
process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;

run("renter and admin see each other's actions, against real Postgres", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = `cn${Date.now().toString(36)}`;
  const phone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  let houseId = "", lens1 = "", lens2 = "", lens3 = "", light1 = "";
  type U = Awaited<ReturnType<typeof mk>>;
  let admin: U, adminOther: U, ana: U, ben: U, pending: U;
  const scopes: string[] = [];

  async function mk(role: "HOUSE_ADMIN" | "CREATOR", o: { houseId?: string; kyc?: "ACTIVE" | "PENDING" | "REJECTED"; name?: string } = {}) {
    return db.user.create({ data: { phone: phone(), role, houseId: o.houseId ?? null, ...(role === "CREATOR" ? { creator: { create: { name: `${tag} ${o.name ?? "Renter"}`, dob: new Date("1995-01-01"), socialHandle: `@${tag}${o.name ?? "r"}`, kycStatus: o.kyc ?? "ACTIVE" } } } : {}) }, include: { creator: true } });
  }
  const fresh = (u: { id: string }) => db.user.findUniqueOrThrow({ where: { id: u.id }, include: { creator: true } });
  const item = (serial: string, category: string, name: string) => db.item.create({ data: { houseId, name: `${tag} ${name}`, category, serial: `${tag}-${serial}`, valueInrPaise: 10_000_000, dayRateInrPaise: 200_000, depositRuleType: "FIXED", depositRuleAmount: 500_000, components: ["Body"], photos: [], qrCode: `QR-${tag}-${serial}` } });
  const versions = async (...s: string[]) => (await import("@/lib/services/live")).versionsOf(s, db);
  const notifs = (userId: string, type?: string) => db.notification.findMany({ where: { userId, channel: "IN_APP", ...(type ? { type } : {}) }, orderBy: { createdAt: "desc" } });

  beforeAll(async () => {
    houseId = (await db.rentalHouse.create({ data: { name: `${tag} house`, address: "t", pickupLocation: "Door" } })).id;
    lens1 = (await item("l1", "LENS", "Lens one")).id; lens2 = (await item("l2", "LENS", "Lens two")).id; lens3 = (await item("l3", "LENS", "Lens three")).id; light1 = (await item("k1", "LIGHTING", "Light")).id;
    admin = await mk("HOUSE_ADMIN", { houseId }); adminOther = await mk("HOUSE_ADMIN");
    ana = await mk("CREATOR", { name: "Ana" }); ben = await mk("CREATOR", { name: "Ben" }); pending = await mk("CREATOR", { kyc: "PENDING", name: "Pending" });
  });
  afterAll(async () => {
    const creators = await db.creatorProfile.findMany({ where: { name: { startsWith: tag } }, select: { userId: true } });
    const cids = creators.map((c) => c.userId);
    const bookings = await db.booking.findMany({ where: { OR: [{ creatorId: { in: cids } }, { houseId }] }, select: { id: true } });
    const bids = bookings.map((b) => b.id);
    await db.passportEntry.deleteMany({ where: { itemId: { in: [lens1, lens2, lens3, light1] } } }).catch(() => {}); // append-only: left in place when the trigger refuses
    await db.bookingItem.deleteMany({ where: { bookingId: { in: bids } } });
    await db.booking.deleteMany({ where: { id: { in: bids } } });
    await db.brief.deleteMany({ where: { creatorId: { in: cids } } });
    await db.notification.deleteMany({ where: { userId: { in: [...cids, admin?.id, adminOther?.id].filter(Boolean) as string[] } } });
    await db.creatorProfile.deleteMany({ where: { userId: { in: cids } } });
    await db.item.deleteMany({ where: { houseId, passport: { none: {} } } });
    await db.user.deleteMany({ where: { id: { in: [...cids, admin?.id, adminOther?.id].filter(Boolean) as string[] } } });
    await db.liveVersion.deleteMany({ where: { scope: { in: scopes } } });
    await db.$disconnect();
  });

  async function pickedUpBooking(creator: U, itemIds: string[]) {
    const brief = await db.brief.create({ data: { creatorId: creator.id, shootType: "product", status: "KIT_SENT" } });
    const code = `CN${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return db.booking.create({ data: { code, creatorId: creator.id, houseId, briefId: brief.id, status: "PICKED_UP", fundingMode: "CREATOR", pickupAt: new Date(Date.now() - 3600_000), returnAt: new Date(Date.now() + 86_400_000), items: { create: itemIds.map((id) => ({ itemId: id, dayRatePaise: 200_000, depositPaise: 500_000, lineStatus: "APPROVED" as const })) } } });
  }

  it("counts up for an audience each time something is announced, and not for anyone else", async () => {
    const { announce } = await import("@/lib/services/live");
    const a = `user:${tag}-a`, b = `user:${tag}-b`; scopes.push(a, b);
    expect(await versions(a, b)).toEqual({ [a]: 0, [b]: 0 });
    await announce(db, [a]); await announce(db, [a, a]); // the same scope twice in one call counts once
    expect(await versions(a, b)).toEqual({ [a]: 2, [b]: 0 });
    await Promise.all([announce(db, [b]), announce(db, [b]), announce(db, [b])]);
    expect((await versions(b))[b]).toBe(3); // concurrent changes are all counted
  });

  it("a notification nudges the person it is for, in the same step", async () => {
    const { notifyAll } = await import("@/lib/services/notifications");
    const s = `user:${ben.id}`; scopes.push(s);
    const before = (await versions(s))[s];
    await notifyAll(db, [{ userId: ben.id, type: "REQUEST_SENT", payload: { href: "/shoots", code: "X" } }]);
    expect((await versions(s))[s]).toBe(before + 1);
  });

  describe("reporting an issue on gear that is out", () => {
    it("records a defect on the passport, alerts the house, confirms to the renter, and moves nobody's booking", async () => {
      const { reportIssue } = await import("@/lib/db/issues");
      const b = await pickedUpBooking(ana, [lens1, light1]);
      const hv = `house:${houseId}`, uv = `user:${ana.id}`; scopes.push(hv, uv);
      const [h0, u0] = [(await versions(hv))[hv], (await versions(uv))[uv]];
      const r = await reportIssue(await fresh(ana) as never, { bookingId: b.id, itemId: lens1, text: "The zoom ring sticks near 50 mm" });
      expect(r).toMatchObject({ ok: true });
      const entry = await db.passportEntry.findFirstOrThrow({ where: { itemId: lens1, kind: "DEFECT" } });
      expect(entry.payload).toMatchObject({ description: "The zoom ring sticks near 50 mm", reportedBy: "renter", bookingCode: b.code });
      const adminNote = (await notifs(admin.id, "ISSUE_REPORTED"))[0];
      expect(adminNote.payload).toMatchObject({ itemName: `${tag} Lens one`, text: "The zoom ring sticks near 50 mm", href: "/concerns" });
      const renterNote = (await notifs(ana.id, "ISSUE_RECORDED"))[0];
      expect(renterNote.payload).toMatchObject({ href: `/shoots/${b.briefId}` });
      expect((renterNote.payload as { at: string }).at).toMatch(/^\d{4}-/); // a timestamp, to show back to them
      expect((await notifs(adminOther.id, "ISSUE_REPORTED"))).toHaveLength(0); // another house hears nothing
      expect((await versions(hv))[hv]).toBeGreaterThan(h0); expect((await versions(uv))[uv]).toBeGreaterThan(u0);
      expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("PICKED_UP"); // visibility only: state is untouched
      expect(await db.auditLog.count({ where: { entityId: b.id, action: "issue.reported", actorId: ana.id } })).toBe(1);
    });

    it("is refused for someone else's booking, an item that is not in it, a booking that is not out, and thin words", async () => {
      const { reportIssue } = await import("@/lib/db/issues");
      const b = await pickedUpBooking(ben, [lens2]);
      expect(await reportIssue(await fresh(ana) as never, { bookingId: b.id, itemId: lens2, text: "That is not my booking" })).toMatchObject({ ok: false });
      expect(await reportIssue(await fresh(ben) as never, { bookingId: b.id, itemId: lens3, text: "Not in this booking at all" })).toMatchObject({ ok: false });
      expect(await reportIssue(await fresh(ben) as never, { bookingId: b.id, itemId: lens2, text: "bad" })).toMatchObject({ ok: false });
      await db.booking.update({ where: { id: b.id }, data: { status: "SETTLED" } });
      expect(await reportIssue(await fresh(ben) as never, { bookingId: b.id, itemId: lens2, text: "It is already over" })).toMatchObject({ ok: false });
      expect(await reportIssue(await fresh(admin) as never, { bookingId: b.id, itemId: lens2, text: "An admin cannot report as a renter" })).toMatchObject({ ok: false });
      expect(await db.passportEntry.count({ where: { itemId: lens2, kind: "DEFECT" } })).toBe(0);
    });

    it("shows the next renter the known quirk", async () => {
      const { itemInfo } = await import("@/lib/db/gear-info");
      const info = (await itemInfo([lens1, lens3]));
      expect(info[lens1].quirk).toMatchObject({ kind: "DEFECT", text: "The zoom ring sticks near 50 mm" });
      expect(info[lens3].quirk).toBeNull();
    });
  });

  describe("checking an ID", () => {
    it("a house admin can approve, and the renter is told and unlocked", async () => {
      const { decideKyc } = await import("@/lib/db/creators");
      expect(await decideKyc(await fresh(admin) as never, pending.id, "ACTIVE")).toEqual({ ok: true });
      expect((await fresh(pending)).creator!.kycStatus).toBe("ACTIVE");
      expect((await notifs(pending.id, "KYC_ACTIVE"))).toHaveLength(1);
    });
    it("rejecting needs a reason, which the renter is shown, and they can send a new ID", async () => {
      const { decideKyc, resubmitId } = await import("@/lib/db/creators");
      const p = await mk("CREATOR", { kyc: "PENDING", name: "Reject" });
      expect(await decideKyc(await fresh(admin) as never, p.id, "REJECTED")).toMatchObject({ ok: false });
      expect(await decideKyc(await fresh(admin) as never, p.id, "REJECTED", "The photo is blurry")).toEqual({ ok: true });
      const rejected = await fresh(p);
      expect(rejected.creator).toMatchObject({ kycStatus: "REJECTED", kycRejectionReason: "The photo is blurry" });
      expect((await notifs(p.id, "KYC_REJECTED"))[0].payload).toMatchObject({ reason: "The photo is blurry" });
      const png = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0])], { type: "image/png" });
      const file = new File([png], "id.png", { type: "image/png" });
      expect(await resubmitId(rejected as never, file)).toEqual({ ok: true });
      expect((await fresh(p)).creator).toMatchObject({ kycStatus: "PENDING", kycRejectionReason: null });
      expect((await notifs(admin.id, "KYC_SUBMITTED")).length).toBeGreaterThan(0);
    });
    it("only an admin or ops can decide, and a decision is made once", async () => {
      const { decideKyc } = await import("@/lib/db/creators");
      const p = await mk("CREATOR", { kyc: "PENDING", name: "Once" });
      expect(await decideKyc(await fresh(ana) as never, p.id, "ACTIVE")).toMatchObject({ ok: false });
      expect(await decideKyc(await fresh(admin) as never, p.id, "ACTIVE")).toEqual({ ok: true });
      expect(await decideKyc(await fresh(adminOther) as never, p.id, "REJECTED", "Changed my mind")).toMatchObject({ ok: false, message: "That account has already been reviewed." });
    });
  });

  describe("an item going out of use", () => {
    it("tells the renters whose unsent kits hold it, and no one else", async () => {
      const { updateItem } = await import("@/lib/db/catalogue");
      const mkDraft = async (u: U, itemIds: string[]) => { const brief = await db.brief.create({ data: { creatorId: u.id, shootType: "product", status: "KIT_SENT" } }); return db.booking.create({ data: { code: `DR${Math.random().toString(36).slice(2, 6).toUpperCase()}`, creatorId: u.id, houseId, briefId: brief.id, status: "DRAFT", items: { create: itemIds.map((id) => ({ itemId: id, dayRatePaise: 200_000, depositPaise: 500_000 })) } } }); };
      const withIt = await mkDraft(ana, [lens3]); await mkDraft(ben, [light1]);
      const it = await db.item.findUniqueOrThrow({ where: { id: lens3 } });
      await updateItem(houseId, lens3, { name: it.name, category: it.category as never, serial: it.serial, value: it.valueInrPaise, dayRate: it.dayRateInrPaise, depositType: it.depositRuleType, depositAmount: it.depositRuleAmount, components: it.components, status: "UNDER_REPAIR" } as never);
      const note = (await notifs(ana.id, "ITEM_UNAVAILABLE"))[0];
      expect(note.payload).toMatchObject({ itemName: it.name, href: `/shoots/${withIt.briefId}` });
      expect(await notifs(ben.id, "ITEM_UNAVAILABLE")).toHaveLength(0);
      await updateItem(houseId, lens3, { name: it.name, category: it.category as never, serial: it.serial, value: it.valueInrPaise, dayRate: it.dayRateInrPaise, depositType: it.depositRuleType, depositAmount: it.depositRuleAmount, components: it.components, status: "AVAILABLE" } as never);
      expect(await notifs(ana.id, "ITEM_UNAVAILABLE")).toHaveLength(1); // coming back says nothing new
    });
  });

  describe("carrying on after a rejection", () => {
    it("rebuilds a turned-down order as a fresh draft in the same house, keeping what is still free", async () => {
      const { rebuildFrom } = await import("@/lib/db/rebuild");
      const brief = await db.brief.create({ data: { creatorId: ana.id, shootType: "interview", notes: "Two chairs and a window", status: "KIT_SENT" } });
      const b = await db.booking.create({ data: { code: `RJ${Math.random().toString(36).slice(2, 6).toUpperCase()}`, creatorId: ana.id, houseId, briefId: brief.id, status: "REJECTED", rejectionReason: "Booked", pickupAt: new Date(), returnAt: new Date(Date.now() + 86_400_000), items: { create: [{ itemId: light1, dayRatePaise: 200_000, depositPaise: 500_000, lineStatus: "REQUESTED" }, { itemId: lens3, dayRatePaise: 200_000, depositPaise: 500_000, lineStatus: "REQUESTED" }] } } });
      const r = await rebuildFrom(await fresh(ana) as never, b.id, "rebuild");
      expect(r).toMatchObject({ ok: true });
      if (!r.ok) return;
      const draft = await db.booking.findFirstOrThrow({ where: { briefId: r.briefId }, include: { items: true } });
      expect(draft).toMatchObject({ status: "DRAFT", houseId, creatorId: ana.id });
      expect(draft.items.map((l) => l.itemId)).toContain(light1);
      expect((await db.brief.findUniqueOrThrow({ where: { id: r.briefId } })).notes).toBe("Two chairs and a window");
      expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("REJECTED"); // the original is untouched
      expect(await rebuildFrom(await fresh(ben) as never, b.id, "rebuild")).toMatchObject({ ok: false }); // someone else's order
      expect(await rebuildFrom(await fresh(ana) as never, draft.id, "rebuild")).toMatchObject({ ok: false }); // only a turned-down one
    });
  });
});
