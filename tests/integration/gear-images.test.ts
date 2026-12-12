import { afterAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import fs from "node:fs/promises";

vi.mock("server-only", () => ({}));
process.env.GEAR_STORAGE = "local";
process.env.NEXT_PUBLIC_GEAR_PUBLIC_BASE = "/gear-public/";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;
const jpeg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 120, g: 130, b: 140 } } }).jpeg().toBuffer();

run("licensed gear pictures against real Postgres", () => {
  process.env.DATABASE_URL = url;
  const db = new PrismaClient({ datasourceUrl: url });
  const key = `test-model-${Math.random().toString(36).slice(2, 8)}`;
  const by = { id: "00000000-0000-4000-8000-000000000001", role: "INVENTORY" as const };
  afterAll(async () => { await db.gearImage.deleteMany({ where: { modelKey: { startsWith: key } } }); for (const d of [key, `${key}-cap`]) await fs.rm(`public/gear-public/${d}`, { recursive: true, force: true }); await db.$disconnect(); });

  it("refuses a third-party picture with no author, licence or link, in the database itself", async () => {
    const bad = (data: object) => db.gearImage.create({ data: { modelKey: key, storagePath: `${key}/x`, width: 1600, height: 1200, source: "WIKIMEDIA", ...data } });
    await expect(bad({})).rejects.toThrow(/provenance/);
    await expect(bad({ author: "A", licence: "CC BY 4.0" })).rejects.toThrow(/provenance/);
    await expect(bad({ author: " ", licence: "CC BY 4.0", sourceUrl: "https://x" })).rejects.toThrow(/provenance/);
    await expect(db.gearImage.create({ data: { modelKey: key, storagePath: `${key}/own`, width: 1600, height: 1200, source: "UPLOAD", status: "APPROVED" } })).rejects.toThrow(/approval/); // approved without an approval date
  });

  it("goes live at once for our own photo, waits for review for anyone else's, and records who approved", async () => {
    const { addGearImage, decideGearImage } = await import("@/lib/db/gear-images");
    const own = await addGearImage({ modelKey: key, bytes: await jpeg(1800, 1200), by });
    expect(own).toMatchObject({ status: "APPROVED", source: "UPLOAD", isCover: true, approvedBy: by.id });
    const third = await addGearImage({ modelKey: key, bytes: await jpeg(1800, 1200), by, thirdParty: { source: "WIKIMEDIA", author: "J. Doe", licence: "CC BY-SA 4.0", sourceUrl: "https://commons.wikimedia.org/wiki/File:X.jpg" } });
    expect(third).toMatchObject({ status: "PENDING_REVIEW", isCover: false, approvedBy: null });
    await decideGearImage(third.id, by.id, "COVER");
    const after = await db.gearImage.findMany({ where: { modelKey: key }, orderBy: { createdAt: "asc" } });
    expect(after.map((r) => [r.status, r.isCover])).toEqual([["APPROVED", false], ["APPROVED", true]]); // one cover per model, and it moved
    expect(after[1].approvedBy).toBe(by.id);
  });

  it("lets a house admin who checked the licence publish a third-party picture, but not inventory staff", async () => {
    const { addGearImage } = await import("@/lib/db/gear-images");
    const t = { source: "PEXELS" as const, author: "A. Lens", licence: "Pexels", sourceUrl: "https://www.pexels.com/photo/1", checkedLicence: true };
    expect((await addGearImage({ modelKey: key, bytes: await jpeg(1600, 1200), by: { ...by, role: "HOUSE_ADMIN" }, thirdParty: t })).status).toBe("APPROVED");
    expect((await addGearImage({ modelKey: key, bytes: await jpeg(1600, 1200), by, thirdParty: t })).status).toBe("PENDING_REVIEW");
  });

  it("shows customers only approved pictures, never pending or rejected ones", async () => {
    const { resolveGear, decideGearImage: _d } = await import("@/lib/db/gear-images");
    void _d;
    const rows = await db.gearImage.findMany({ where: { modelKey: key, status: "PENDING_REVIEW" } });
    expect(rows.length).toBeGreaterThan(0);
    await db.gearImage.updateMany({ where: { id: rows[0].id }, data: { status: "REJECTED" } });
    const r = (await resolveGear([{ id: "11111111-1111-4111-8111-111111111111", name: "Test", category: "CAMERA", modelKey: key }]))["11111111-1111-4111-8111-111111111111"];
    expect(r.gallery.length).toBeGreaterThan(0);
    const pending = new Set((await db.gearImage.findMany({ where: { modelKey: key, status: { not: "APPROVED" } } })).map((x) => x.id));
    for (const g of r.gallery) expect(pending.has(g.id)).toBe(false);
    expect(r.gallery.filter((g) => g.attribution).every((g) => /·/.test(g.attribution!.text))).toBe(true); // every third-party picture carries its credit
  });

  it("rejects small, oversize and non-image files before anything is stored", async () => {
    const { addGearImage } = await import("@/lib/db/gear-images");
    await expect(addGearImage({ modelKey: key, bytes: await jpeg(800, 600), by })).rejects.toThrow(/1200/);
    await expect(addGearImage({ modelKey: key, bytes: new TextEncoder().encode("not an image at all, just text"), by })).rejects.toThrow(/JPEG/);
    await expect(addGearImage({ modelKey: key, bytes: new Uint8Array(16 * 1024 * 1024), by })).rejects.toThrow(/15 MB/);
    await expect(addGearImage({ modelKey: key, bytes: await jpeg(1600, 1200), by, thirdParty: { source: "UNSPLASH", author: "", licence: "Unsplash", sourceUrl: "https://u" } })).rejects.toThrow(/whose photo/);
  });

  it("holds at most eight pictures per gallery", async () => {
    const { addGearImage } = await import("@/lib/db/gear-images");
    const k2 = `${key}-cap`;
    try {
      for (let n = 0; n < 8; n++) await addGearImage({ modelKey: k2, bytes: await jpeg(1300, 1000), by });
      await expect(addGearImage({ modelKey: k2, bytes: await jpeg(1300, 1000), by })).rejects.toThrow(/up to 8/);
    } finally { await db.gearImage.deleteMany({ where: { modelKey: k2 } }); }
  }, 120_000);
});
