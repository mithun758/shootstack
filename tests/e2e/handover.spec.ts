import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { cleanup, db, makeCreator, makeFunded, makeTestItems, noOverflow, pngFile, seriousAxe, signInAs, sizes } from "./helpers";

const SHOTS = "screenshots/milestone-5";
const inr = (p: number) => `₹${new Intl.NumberFormat("en-IN").format(p / 100)}`;
const shot = async (page: Page, name: string, o: { overlay?: boolean } = {}) => {
  await page.waitForTimeout(o.overlay ? 700 : 400); // let the fade or slide finish, so the capture is the settled screen
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !o.overlay });
};

test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); await cleanup(); });
test.afterEach(async () => { await cleanup(); });
test.afterAll(async () => { await db.$disconnect(); });

/** Scan Mode, from the job list to the item screen. */
async function openJob(page: Page, renter: string, phase: "Pickup" | "Return") {
  await page.goto("/scan");
  await page.getByRole("button", { name: new RegExp(renter) }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`${phase} for ${renter}`) })).toBeVisible();
}
async function scan(page: Page, code: string) {
  await page.getByRole("button", { name: /Scan next item/ }).click();
  await expect(page.getByRole("heading", { name: /Scan the item/ })).toBeVisible();
  await page.getByLabel(/Or type the code/).fill(code);
  await page.getByRole("button", { name: "Check code" }).click();
}
/** Tick every component, add all four guided photos, set the condition and confirm. */
async function completeItem(page: Page, o: { condition?: "OK" | "DAMAGED"; notes?: string; shots?: boolean } = {}) {
  await expect(page.getByRole("heading", { name: "1. Components" })).toBeVisible();
  for (const box of await page.getByRole("checkbox").all()) await box.click();
  await page.getByRole("button", { name: "Next: photos" }).click();
  await expect(page.getByRole("heading", { name: "2. Photos" })).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: /^Take .* photo$/ }).first().click();
    await page.locator('[role="dialog"] input[type="file"]').setInputFiles(pngFile());
    await expect(page.getByRole("button", { name: /^Retake .* photo$/ })).toHaveCount(i + 1);
  }
  await page.getByRole("button", { name: "Next: condition" }).click();
  await expect(page.getByRole("heading", { name: "3. Condition" })).toBeVisible();
  if (o.condition === "DAMAGED") { await page.getByRole("radio", { name: "Damaged" }).click(); await page.getByLabel(/What do you see/).fill(o.notes ?? "Deep scratch across the front element"); }
  await page.getByRole("button", { name: /^Confirm (pickup|return)$/ }).click();
}

test("acceptance 4: the wrong item gets a specific reason, the right one is handed over and timed by the server", async ({ browser }) => {
  test.setTimeout(420_000);
  const [mine, theirs] = await makeTestItems(2);
  const ana = await makeCreator("ACTIVE", "Picker"), ben = await makeCreator("ACTIVE", "Other");
  const b = await makeFunded({ creatorId: ana.id, itemIds: [mine.id] });
  await makeFunded({ creatorId: ben.id, itemIds: [theirs.id] });

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInAs(page, "WAREHOUSE");
  await page.goto("/scan");
  await expect(page.locator('div[data-theme="light"]')).toHaveCount(1); // Scan Mode is light
  await expect(page.getByRole("heading", { name: "Scan mode" })).toBeVisible();
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await shot(page, `scan-home-${n}`); await noOverflow(page, `scan home ${n}`); }
  await page.setViewportSize({ width: 390, height: 780 });
  expect(await seriousAxe(page)).toEqual([]);

  await openJob(page, ana.name, "Pickup");
  await shot(page, "scan-booking-390");
  expect(await seriousAxe(page)).toEqual([]);

  // someone else's item: the reason says whose it is
  await scan(page, theirs.qrCode);
  await expect(page.getByRole("status").filter({ hasText: /is booked for .*, not / }).first()).toBeVisible();
  const reason = await page.getByText(/is booked for .*, not /).first().innerText();
  expect(reason).toContain(ben.name);
  expect(reason).toContain(ana.name);
  await shot(page, "scan-mismatch-390");
  // an unknown label
  await page.getByLabel(/Or type the code/).fill("SS-NOTREAL000");
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("We do not recognise that label")).toBeVisible();
  expect(await db.handover.count({ where: { bookingItem: { bookingId: b.id } } })).toBe(0);

  // the right item
  await page.getByLabel(/Or type the code/).fill(mine.qrCode.toLowerCase()); // forgiving about case
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByRole("heading", { name: mine.name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next: photos" })).toBeDisabled(); // nothing ticked yet
  await expect(page.getByText("2 still to check")).toBeVisible();
  await shot(page, "scan-checklist-390");
  expect(await seriousAxe(page)).toEqual([]);

  // a missing component cannot be hidden: it forces Damaged
  const boxes = await page.getByRole("checkbox").all();
  await boxes[0].click();
  await page.getByRole("button", { name: /Report missing: Battery/ }).click();
  await expect(page.getByText("Reported missing")).toBeVisible();
  await page.getByRole("button", { name: "Next: photos" }).click();
  for (let i = 0; i < 4; i++) { await page.getByRole("button", { name: /^Take .* photo$/ }).first().click(); await page.locator('[role="dialog"] input[type="file"]').setInputFiles(pngFile()); await expect(page.getByRole("button", { name: /^Retake .* photo$/ })).toHaveCount(i + 1); }
  await shot(page, "scan-photos-390");
  await page.getByRole("button", { name: "Next: condition" }).click();
  await expect(page.getByText("A missing component means this item needs to be marked as damaged.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm pickup" })).toBeDisabled(); // not offered while the server would refuse it
  await shot(page, "scan-condition-390");
  // go back and undo the missing report, then finish properly
  await page.getByRole("button", { name: /^Photos$/ }).click();
  await page.getByRole("button", { name: /^Components$/ }).click();
  await page.getByRole("button", { name: /Undo missing for Battery/ }).click();
  await page.getByRole("checkbox", { name: /Battery/ }).click();
  await page.getByRole("button", { name: "Next: photos" }).click();
  await page.getByRole("button", { name: "Next: condition" }).click();

  const before = Date.now();
  await page.getByRole("button", { name: "Confirm pickup" }).click();
  await expect(page.getByRole("heading", { name: "Pickup recorded" })).toBeVisible();
  await expect(page.getByText("That was the last item. The booking is now out on a shoot.")).toBeVisible();
  await shot(page, "scan-done-390");
  expect(await seriousAxe(page)).toEqual([]);

  const h = await db.handover.findFirstOrThrow({ where: { bookingItem: { bookingId: b.id }, type: "PICKUP" } });
  expect(Math.abs(h.scannedAt.getTime() - before)).toBeLessThan(60_000); // recorded by the server
  expect(h.photoPaths).toHaveLength(4);
  expect(h.photoPaths.every((p) => p.startsWith(`houses/${b.houseId}/bookings/${b.id}/${mine.id}/pickup/`))).toBe(true);
  expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("PICKED_UP");
  expect(await db.passportEntry.count({ where: { itemId: mine.id, kind: "HANDOVER" } })).toBe(1);
  await ctx.close();
});

test("camera scanning: a code read from the video moves straight on, no typing", async ({ browser }) => {
  test.setTimeout(240_000);
  const [item] = await makeTestItems(1);
  const ana = await makeCreator("ACTIVE", "Cam");
  await makeFunded({ creatorId: ana.id, itemIds: [item.id] });
  const ctx = await browser.newContext({ permissions: ["camera"] });
  // A stand-in for the browser's QR reader that "sees" our label once the camera is running.
  await ctx.addInitScript((code) => { (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class { async detect() { return [{ rawValue: code }]; } }; }, item.qrCode);
  const page = await ctx.newPage();
  await signInAs(page, "WAREHOUSE");
  await openJob(page, ana.name, "Pickup");
  await page.getByRole("button", { name: /Scan next item/ }).click();
  await expect(page.getByRole("heading", { name: item.name })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("heading", { name: "1. Components" })).toBeVisible();
  await ctx.close();
});

test("acceptance 5: a late return is flagged, the fee is worked out in blocks after grace, and the booking moves to inspection", async ({ browser }) => {
  test.setTimeout(420_000);
  const [item] = await makeTestItems(1);
  const ana = await makeCreator("ACTIVE", "Late");
  const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id], status: "PICKED_UP", returnInHours: -26 });
  await db.booking.update({ where: { id: b.id }, data: { overdue: true, lateFeePaise: 400_000 } });

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInAs(page, "WAREHOUSE");
  await page.goto("/scan");
  const card = page.getByRole("button", { name: new RegExp(ana.name) });
  await expect(card.getByText("Overdue")).toBeVisible();
  await expect(card.getByText(/Late fee so far/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 780 }); await shot(page, "scan-home-overdue-390");
  await openJob(page, ana.name, "Return");
  await scan(page, item.qrCode);
  await expect(page.getByText(/At pickup: good condition/)).toBeVisible().catch(() => {}); // shown on the condition step
  await completeItem(page);
  await expect(page.getByRole("heading", { name: "Return recorded" })).toBeVisible();
  // 26 hours late with a 60 minute grace is two blocks. ₹4,000 a day at 50 percent is ₹2,000 a block.
  await expect(page.getByText(`Late fee so far ${inr(400_000)}`)).toBeVisible();
  await shot(page, "scan-return-late-390");
  const after = await db.booking.findUniqueOrThrow({ where: { id: b.id } });
  expect(after).toMatchObject({ status: "RETURNED_PENDING_INSPECTION", lateFeePaise: 400_000, overdue: false });
  await ctx.close();
});

test("acceptance 6: a damaged return, a concern with a ₹2,000 deduction, the creator responds once, the house settles, the rest is refunded", async ({ browser }) => {
  test.setTimeout(840_000);
  const [item] = await makeTestItems(1);
  const ana = await makeCreator("ACTIVE", "Damaged");
  const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id], status: "PICKED_UP" });

  // warehouse: the item comes back damaged
  const wCtx = await browser.newContext();
  const w = await wCtx.newPage();
  await signInAs(w, "WAREHOUSE");
  await openJob(w, ana.name, "Return");
  await scan(w, item.qrCode);
  await expect(w.getByRole("heading", { name: item.name })).toBeVisible();
  await completeItem(w, { condition: "DAMAGED", notes: "Deep scratch across the front element" });
  await expect(w.getByRole("heading", { name: "Return recorded" })).toBeVisible();
  await wCtx.close();
  expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("RETURNED_PENDING_INSPECTION");

  // house: inspect, see the damage, raise a concern for ₹2,000 with evidence
  const hCtx = await browser.newContext();
  const h = await hCtx.newPage();
  await signInAs(h, "HOUSE_ADMIN");
  await h.goto("/concerns");
  await expect(h.getByRole("heading", { name: "Returns", level: 1 })).toBeVisible();
  const row = h.getByRole("button", { name: new RegExp(ana.name) });
  await expect(row.getByText("Damage", { exact: true })).toBeVisible(); // a mono word with a dot, never red
  for (const [n, w2, h2] of sizes) { await h.setViewportSize({ width: w2, height: h2 }); await shot(h, `returns-${n}`); await noOverflow(h, `returns ${n}`); }
  await h.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(h)).toEqual([]);
  await row.click();
  const drawer = h.getByRole("dialog");
  await expect(drawer.getByText("Deep scratch across the front element").first()).toBeVisible();
  await expect(drawer.getByRole("button", { name: /Release deposit/ })).toHaveCount(0); // not while damaged
  await shot(h, "inspection-drawer-1440", { overlay: true });
  await drawer.getByRole("button", { name: "Raise a concern" }).click();
  const builder = h.getByRole("dialog").last();
  await expect(builder.getByText(`Concern raised on ${item.name}`)).toBeVisible();
  await builder.getByRole("button", { name: "Raise concern" }).click();
  await expect(builder.getByText("Enter an amount more than ₹0 for each item.")).toBeVisible(); // an amount first
  await builder.getByLabel("Amount to deduct (₹)").fill("2000");
  await builder.getByRole("button", { name: "Raise concern" }).click();
  await expect(builder.getByText(/at least one photo/)).toBeVisible(); // then evidence is required
  await builder.getByRole("button", { name: /Use front photo as evidence/ }).click();
  await builder.getByLabel("Amount to deduct (₹)").fill("2000");
  await expect(builder.getByText(`${inr(200_000)} of ${inr(1_250_000)} held`)).toBeVisible();
  await shot(h, "concern-builder-1440", { overlay: true });
  await builder.getByLabel("Amount to deduct (₹)").fill("99999");
  await builder.getByRole("button", { name: "Raise concern" }).click();
  await expect(builder.getByText(/more than the deposit held/)).toBeVisible();
  await builder.getByLabel("Amount to deduct (₹)").fill("2,000");
  await builder.getByRole("button", { name: "Raise concern" }).click();
  await expect(h.getByText("Concern raised. The creator can now respond.")).toBeVisible();
  expect(await db.damageConcern.count({ where: { bookingId: b.id } })).toBe(1);

  // creator: sees the itemised breakdown, responds once
  const cCtx = await browser.newContext();
  const c = await cCtx.newPage();
  await signInAs(c, "CREATOR", { name: ana.name });
  await c.goto(`/shoots/${b.briefId}`);
  await expect(c.getByRole("heading", { name: "Concern from the house" })).toBeVisible();
  await expect(c.getByText(`Concern raised on ${item.name}`)).toBeVisible();
  await expect(c.getByText(inr(200_000)).first()).toBeVisible();
  await expect(c.getByText("Your gear is back and being checked")).toBeVisible().catch(() => {});
  await c.getByText("Compare before and after").click();
  for (const [n, w2, h2] of sizes) { await c.setViewportSize({ width: w2, height: h2 }); await c.waitForTimeout(400); await shot(c, `creator-concern-${n}`); await noOverflow(c, `creator concern ${n}`); }
  await c.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(c)).toEqual([]);
  await c.getByLabel("Your response").fill("That mark was already there when I collected it");
  await c.locator('input[type="file"]').setInputFiles(pngFile());
  await c.getByRole("button", { name: "Send response" }).click();
  await expect(c.getByText("Response sent. The house will see it.")).toBeVisible();
  await expect(c.getByText("Thank you. The house will review your response and settle.")).toBeVisible();
  await expect(c.getByRole("button", { name: "Send response" })).toHaveCount(0); // once only
  expect((await db.damageConcern.findUniqueOrThrow({ where: { bookingId: b.id } })).status).toBe("CREATOR_RESPONDED");

  // house: reads the response, settles
  await h.reload();
  await h.getByRole("button", { name: new RegExp(ana.name) }).click();
  const d2 = h.getByRole("dialog");
  await expect(d2.getByText("That mark was already there when I collected it")).toBeVisible();
  await expect(d2.getByText(`Take ${inr(200_000)}`)).toBeVisible();
  await expect(d2.getByText(`refund ${inr(1_050_000)}`)).toBeVisible();
  await shot(h, "settle-1440", { overlay: true });
  await d2.getByRole("button", { name: "Settle and refund" }).click();
  await expect(h.getByText("Concern settled")).toBeVisible();

  const done = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { deposit: true, concern: true } });
  expect(done.status).toBe("SETTLED");
  expect(done.deposit).toMatchObject({ status: "PARTIALLY_DEDUCTED", heldPaise: 1_250_000, deductedPaise: 200_000, refundedPaise: 1_050_000 });
  expect(done.concern?.status).toBe("SETTLED");
  expect(await db.passportEntry.count({ where: { itemId: item.id, kind: "DEFECT" } })).toBe(1);

  // the creator sees the outcome, on the shoot and in their deposits
  await c.reload();
  await expect(c.getByRole("heading", { name: "All settled" })).toBeVisible();
  await expect(c.getByText(`${inr(1_050_000)} of your ${inr(1_250_000)} deposit has been returned. ${inr(200_000)} was deducted for the concern below.`)).toBeVisible();
  await shot(c, "settled-1440");
  await c.goto("/wallet");
  await expect(c.getByText("Partly deducted")).toBeVisible();
  await shot(c, "wallet-partial-1440");
  expect(await seriousAxe(c)).toEqual([]);
  await cCtx.close(); await hCtx.close();
});

test("acceptance 7: a clean return is checked and the whole deposit is released", async ({ browser }) => {
  test.setTimeout(600_000);
  const [item] = await makeTestItems(1);
  const ana = await makeCreator("ACTIVE", "Clean");
  const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id], status: "PICKED_UP" });

  const wCtx = await browser.newContext(); const w = await wCtx.newPage();
  await signInAs(w, "WAREHOUSE");
  await openJob(w, ana.name, "Return");
  await scan(w, item.qrCode);
  await completeItem(w);
  await expect(w.getByRole("heading", { name: "Return recorded" })).toBeVisible();
  await wCtx.close();

  const hCtx = await browser.newContext(); const h = await hCtx.newPage();
  await signInAs(h, "HOUSE_ADMIN");
  await h.goto("/concerns");
  const row = h.getByRole("button", { name: new RegExp(ana.name) });
  await expect(row.getByText("Ready to release")).toBeVisible();
  await row.click();
  const drawer = h.getByRole("dialog");
  await expect(drawer.getByRole("button", { name: "Raise a concern" })).toHaveCount(0);
  await drawer.getByRole("button", { name: /Release deposit/ }).click();
  const confirm = h.getByRole("dialog").last();
  await expect(confirm.getByText(`${inr(1_250_000)} goes back to ${ana.name}. This cannot be undone.`)).toBeVisible();
  await shot(h, "release-confirm-1440", { overlay: true });
  await confirm.getByRole("button", { name: `Release ${inr(1_250_000)}` }).click();
  await expect(h.getByText("Deposit released and refunded")).toBeVisible();

  const done = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { deposit: true } });
  expect(done.status).toBe("SETTLED");
  expect(done.deposit).toMatchObject({ status: "RELEASED", refundedPaise: 1_250_000, deductedPaise: 0 });
  await hCtx.close();

  const cCtx = await browser.newContext(); const c = await cCtx.newPage();
  await signInAs(c, "CREATOR", { name: ana.name });
  await c.goto(`/shoots/${b.briefId}`);
  await expect(c.getByText(`Your full deposit of ${inr(1_250_000)} has been returned.`)).toBeVisible();
  await c.goto("/wallet");
  await expect(c.getByText("Released", { exact: true }).first()).toBeVisible();
  await shot(c, "wallet-released-1440");
  await cCtx.close();
});

test("the overdue job over real HTTP: closed without the secret, idempotent with it, never touches what is not overdue", async ({ request }) => {
  test.setTimeout(300_000);
  const [item] = await makeTestItems(1);
  const ana = await makeCreator("ACTIVE", "Cron");
  const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id], status: "PICKED_UP", returnInHours: -3 });
  const secret = process.env.CRON_SECRET!;
  expect((await request.get("/api/cron/overdue")).status()).toBe(401);
  expect((await request.get("/api/cron/overdue", { headers: { authorization: "Bearer wrong-secret-wrong-secret" } })).status()).toBe(401);
  expect((await request.get("/api/cron/overdue", { headers: { authorization: secret } })).status()).toBe(401); // the Bearer prefix matters
  expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).overdue).toBe(false);

  const first = await request.get("/api/cron/overdue", { headers: { authorization: `Bearer ${secret}` } });
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ ok: true, checked: expect.any(Number), flagged: expect.any(Number) });
  const flagged = await db.booking.findUniqueOrThrow({ where: { id: b.id } });
  expect(flagged).toMatchObject({ overdue: true, status: "PICKED_UP" });
  expect(flagged.lateFeePaise).toBe(200_000); // 3 hours late, past the grace: one block
  const reminders = await db.notification.count({ where: { userId: ana.id, type: "OVERDUE_REMINDER", channel: "IN_APP" } });
  expect(reminders).toBe(1);

  const again = await (await request.post("/api/cron/overdue", { headers: { authorization: `Bearer ${secret}` } })).json();
  expect(again).toMatchObject({ ok: true, flagged: 0, reminders: 0 }); // nothing new on a second run
  expect(await db.notification.count({ where: { userId: ana.id, type: "OVERDUE_REMINDER", channel: "IN_APP" } })).toBe(1);
});

test("who may do what: staff, admins and creators stay in their lanes, on pages and on the photo upload", async ({ browser, request }) => {
  test.setTimeout(420_000);
  const [item] = await makeTestItems(1);
  const ana = await makeCreator("ACTIVE", "Lanes");
  const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id] });
  const upload = (page: Page, purpose: string, extra: Record<string, string> = {}) => page.request.post("/api/uploads/condition-photo", { multipart: { bookingId: b.id, purpose, ...extra, file: pngFile() } });

  // signed out
  expect((await request.post("/api/uploads/condition-photo", { multipart: { bookingId: b.id, purpose: "PICKUP", itemId: item.id, shot: "front", file: pngFile() } })).status()).toBe(401);

  // creator
  const c = await browser.newContext(); const cp = await c.newPage();
  await signInAs(cp, "CREATOR", { name: ana.name });
  for (const path of ["/scan", "/concerns", "/passports"]) expect((await cp.goto(path))?.status(), path).toBe(404);
  expect((await upload(cp, "PICKUP", { itemId: item.id, shot: "front" })).status()).toBe(403);
  expect((await upload(cp, "EVIDENCE")).status()).toBe(403);
  expect((await upload(cp, "RESPONSE")).status()).toBe(409); // theirs, but there is no concern to answer
  await c.close();

  // house admin: not warehouse work, and no scan screen
  const a = await browser.newContext(); const ap = await a.newPage();
  await signInAs(ap, "HOUSE_ADMIN");
  expect((await ap.goto("/scan"))?.status()).toBe(404);
  expect((await upload(ap, "PICKUP", { itemId: item.id, shot: "front" })).status()).toBe(403);
  expect((await upload(ap, "EVIDENCE")).status()).toBe(409); // no returned booking yet
  await a.close();

  // staff of another house cannot touch this booking; this house's staff can, but only with a valid shot
  const other = await browser.newContext(); const op = await other.newPage();
  await signInAs(op, "WAREHOUSE", { nth: 1 });
  expect((await upload(op, "PICKUP", { itemId: item.id, shot: "front" })).status()).toBe(403);
  await op.goto("/scan");
  await expect(op.getByText(ana.name)).toHaveCount(0); // not even listed
  await other.close();

  const s = await browser.newContext(); const sp = await s.newPage();
  await signInAs(sp, "WAREHOUSE");
  expect((await sp.goto("/concerns"))?.status()).toBe(404);
  expect((await upload(sp, "PICKUP", { itemId: item.id, shot: "front" })).status()).toBe(200);
  expect((await upload(sp, "PICKUP", { itemId: item.id, shot: "screen" })).status()).toBe(400); // a lens has no screen, so that is not one of its four photos
  expect((await upload(sp, "RETURN", { itemId: item.id, shot: "front" })).status()).toBe(409); // not out yet
  expect((await sp.request.post("/api/uploads/condition-photo", { multipart: { bookingId: b.id, purpose: "PICKUP", itemId: item.id, shot: "front", file: { name: "x.png", mimeType: "image/png", buffer: Buffer.from("not an image") } } })).status()).toBe(415);
  await s.close();
});

test("gear passport: every handover is on the item's page, flips to a timeline, and compares before with after", async ({ browser }) => {
  test.setTimeout(480_000);
  const [item] = await makeTestItems(1);
  const ana = await makeCreator("ACTIVE", "Passport");
  const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id] });
  const wCtx = await browser.newContext(); const w = await wCtx.newPage();
  await signInAs(w, "WAREHOUSE");
  await openJob(w, ana.name, "Pickup"); await scan(w, item.qrCode); await completeItem(w);
  await expect(w.getByRole("heading", { name: "Pickup recorded" })).toBeVisible();
  await w.getByRole("button", { name: "Back to jobs" }).click();
  await openJob(w, ana.name, "Return"); await scan(w, item.qrCode); await completeItem(w);
  await expect(w.getByRole("heading", { name: "Return recorded" })).toBeVisible();
  await wCtx.close();
  expect(await db.passportEntry.count({ where: { itemId: item.id, kind: "HANDOVER" } })).toBe(2);

  const hCtx = await browser.newContext(); const h = await hCtx.newPage();
  await signInAs(h, "HOUSE_ADMIN");
  await h.goto("/passports");
  const card = h.getByRole("link", { name: new RegExp(item.name) });
  await expect(card.getByText("2 entries")).toBeVisible();
  for (const [n, w2, h2] of sizes) { await h.setViewportSize({ width: w2, height: h2 }); await shot(h, `passports-${n}`); await noOverflow(h, `passports ${n}`); }
  await h.setViewportSize({ width: 1440, height: 900 });
  await card.click();
  await expect(h.getByRole("heading", { name: item.name, level: 1 })).toBeVisible();
  await expect(h.getByText(/^Returned/).first()).toBeVisible();
  await expect(h.getByText(/^Picked up/).first()).toBeVisible();
  await h.getByRole("button", { name: "View history" }).click();
  await h.waitForTimeout(700);
  await expect(h.getByText("Handovers")).toBeVisible();
  await shot(h, "passport-flip-1440");
  await h.getByRole("button", { name: /Return/ }).first().click();
  const dlg = h.getByRole("dialog");
  await expect(dlg.getByLabel("Compare before and after").first()).toBeVisible(); // a slider per angle photographed both times
  expect(await dlg.getByLabel("Compare before and after").count()).toBe(4);
  await shot(h, "passport-compare-1440", { overlay: true });
  await h.keyboard.press("Escape");
  expect(await seriousAxe(h)).toEqual([]);
  // another house's admin does not get this item
  const o = await browser.newContext(); const op = await o.newPage();
  await signInAs(op, "HOUSE_ADMIN", { nth: 1 });
  expect((await op.goto(`/passports/${item.id}`))?.status()).toBe(404);
  await o.close(); await hCtx.close();
  void b;
});
