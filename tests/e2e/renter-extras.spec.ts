import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { cleanup, db, makeBooking, makeCreator, makeFunded, makeTestItems, noOverflow, seriousAxe, signInAs, sizes } from "./helpers";

/** The renter-side rows of the event map that need no admin screen: pictures, verification, issues, the rental strip, swaps. */
const SHOTS = "screenshots/redesign-3b";
test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); await cleanup(); });
test.afterEach(async () => { await cleanup(); });
test.afterAll(async () => { await db.$disconnect(); });

test("the kit shows a picture for every item, a preview on hover, and the item's passport in a drawer", async ({ page }) => {
  test.setTimeout(240_000);
  const items = await makeTestItems(3);
  const c = await makeCreator("ACTIVE", "Pics");
  const b = await makeBooking({ creatorId: c.id, itemIds: items.map((i) => i.id), status: "DRAFT" });
  // a known quirk on the passport of the first item, from an earlier return
  await db.passportEntry.create({ data: { itemId: items[0].id, kind: "DEFECT", payload: { bookingCode: "E2E-OLD", description: "The tripod collar is a little loose", renterName: "Earlier renter" } } });
  const bad: string[] = [];
  page.on("response", (r) => { if (r.request().resourceType() === "image" && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await signInAs(page, "CREATOR", { name: c.name });
  await page.goto(`/shoots/${b.briefId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Your kit." })).toBeVisible();

  const frames = page.locator("section[aria-labelledby='kit-h'] > ul > li [data-gear-image]");
  await expect(frames).toHaveCount(3); // one picture, or a drawing, for every item
  for (const f of await frames.all()) { const box = await f.boundingBox(); expect(Math.round(box!.width)).toBe(96); expect(Math.round(box!.height)).toBe(72); }
  await expect(page.getByText("Known quirk").first()).toBeVisible();

  // hover: a 320 px preview follows the pointer
  const first = page.getByRole("button", { name: new RegExp(`^Details for ${items[0].name}`) });
  await first.hover();
  const preview = page.locator("[data-preview]");
  await expect(preview).toBeVisible();
  expect(Math.round((await preview.boundingBox())!.width)).toBe(320);
  await page.mouse.move(0, 0);
  await expect(preview).toHaveCount(0);

  // the drawer: spec rows, the passport summary and the quirk
  await first.click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByRole("heading", { name: items[0].name })).toBeVisible();
  await expect(drawer.getByText("Day rate")).toBeVisible(); await expect(drawer.getByText("Deposit")).toBeVisible(); await expect(drawer.getByText("In the box")).toBeVisible();
  await expect(drawer.getByText("The tripod collar is a little loose")).toBeVisible();
  await expect(drawer.getByText("In your kit")).toBeVisible();
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/item-drawer-${n}.png` }); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);
  await page.keyboard.press("Escape");
  expect(bad).toEqual([]); // no picture on the screen came back with an error
});

test("an item that goes under repair is flagged on the draft kit, and the kit cannot go on until it is swapped", async ({ page }) => {
  test.setTimeout(240_000);
  const items = await makeTestItems(2);
  const spare = await makeTestItems(1);
  const c = await makeCreator("ACTIVE", "Repair");
  const b = await makeBooking({ creatorId: c.id, itemIds: [items[0].id, items[1].id], status: "DRAFT" });
  await db.item.update({ where: { id: items[0].id }, data: { status: "UNDER_REPAIR" } });
  await signInAs(page, "CREATOR", { name: c.name });
  await page.goto(`/shoots/${b.briefId}`);
  await expect(page.locator("[data-unavailable]")).toHaveCount(1);
  await expect(page.getByText("Unavailable · swap")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to dates" })).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/kit-unavailable-1440.png`, fullPage: true });
  await page.getByRole("button", { name: `Use ${spare[0].name}` }).click();
  await expect(page.locator("section[aria-labelledby='kit-h']")).toHaveAttribute("data-saving", "false", { timeout: 30_000 });
  await expect(page.locator("[data-unavailable]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue to dates" })).toBeEnabled();
});

test("verification pending: the kit and prices are open, the order is not, and a rejection says why and lets them send a new ID", async ({ page }) => {
  test.setTimeout(300_000);
  const c = await makeCreator("PENDING", "Verify");
  await signInAs(page, "CREATOR", { name: c.name });
  await page.goto("/brief");
  await expect(page.getByRole("heading", { level: 1, name: "Drop the brief." })).toBeVisible(); // a pending renter can start
  await page.getByRole("button", { name: /Aurora serum launch/ }).click();
  await page.getByRole("button", { name: "See your kit" }).click({ timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Your kit." })).toBeVisible();
  await expect(page.locator("span.fig").first()).toBeVisible(); // prices
  await page.getByRole("button", { name: "Continue to dates" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pick the days." })).toBeVisible();
  const kyc = page.locator("[data-kyc]");
  await expect(kyc).toContainText("Verification pending");
  await expect(kyc).toContainText(/Submitted \d{1,2} \w{3} \d{4} · \d{1,2}:\d{2}/); // a timestamp
  await expect(page.getByRole("button", { name: "Place order" })).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/checkout-verification-pending-1440.png`, fullPage: true });
  expect(await seriousAxe(page)).toEqual([]);
  expect(await db.booking.count({ where: { creatorId: c.id, status: { not: "DRAFT" } } })).toBe(0);

  // rejected: the reason is shown with a way to send a new ID
  await db.creatorProfile.update({ where: { userId: c.id }, data: { kycStatus: "REJECTED", kycRejectionReason: "The photo is blurry" } });
  await page.reload();
  await expect(page.getByRole("button", { name: "Continue to dates" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to dates" }).click();
  await expect(page.locator("[data-kyc='REJECTED']")).toContainText("The photo is blurry");
  await page.locator('input[type="file"]').setInputFiles({ name: "id.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
  await page.getByRole("button", { name: "Send ID again" }).click();
  await expect(page.locator("[data-kyc='PENDING']")).toBeVisible({ timeout: 30_000 });
  expect((await db.creatorProfile.findUniqueOrThrow({ where: { userId: c.id } })).kycRejectionReason).toBeNull();
});

test("while the gear is out: the strip shows the kit, the time left and the deposit; a report reaches the house; overdue shows the fee running", async ({ browser }) => {
  test.setTimeout(300_000);
  const items = await makeTestItems(2);
  const c = await makeCreator("ACTIVE", "Strip");
  const b = await makeFunded({ creatorId: c.id, itemIds: items.map((i) => i.id), status: "PICKED_UP", returnInHours: 28 });
  const renter = await (await browser.newContext()).newPage();
  const admin = await (await browser.newContext()).newPage();
  await signInAs(renter, "CREATOR", { name: c.name });
  await signInAs(admin, "HOUSE_ADMIN"); await admin.goto("/inbox");
  const alerts = async () => Number(((await admin.getByRole("button", { name: /^Alerts/ }).innerText()).match(/\d+/) ?? ["0"])[0]);
  await expect(admin.getByRole("button", { name: /^Alerts/ })).toBeVisible();
  const before = await alerts();
  await renter.goto("/shoots");
  const strip = renter.getByRole("complementary", { name: "Your rental right now" });
  await expect(strip).toBeVisible();
  await expect(strip.locator("[data-gear-image]")).toHaveCount(2);
  await expect(strip.getByText(/DUE BACK IN 1D \d+H/)).toBeVisible();
  await expect(strip.getByText("Deposit held")).toBeVisible();
  await renter.screenshot({ path: `${SHOTS}/rental-strip-1440.png` });
  for (const [n, w, h] of sizes) { await renter.setViewportSize({ width: w, height: h }); await noOverflow(renter, `strip ${n}`); }
  await renter.setViewportSize({ width: 1440, height: 900 });

  // report an issue: the house is alerted without a reload, and the renter gets a timestamp
  await strip.getByRole("button", { name: "Report issue" }).click();
  await renter.getByLabel("Which item").selectOption(items[0].id);
  await renter.getByLabel("What happened").fill("The handle came loose on the first morning");
  await renter.screenshot({ path: `${SHOTS}/report-issue-1440.png` });
  await renter.getByRole("button", { name: "Send report" }).click();
  await expect(strip.getByText(/Reported \d{1,2} \w{3} \d{4} · /)).toBeVisible({ timeout: 30_000 });
  await expect.poll(alerts, { timeout: 4000 }).toBeGreaterThan(before); // the house is alerted without a reload
  expect(await db.passportEntry.count({ where: { itemId: items[0].id, kind: "DEFECT" } })).toBe(1);

  // past due: the strip turns, with the daily fee and the fee so far
  await db.booking.update({ where: { id: b.id }, data: { returnAt: new Date(Date.now() - 3 * 3_600_000), lateFeePaise: 200_000 } });
  await renter.goto("/wallet");
  await expect(strip).toHaveAttribute("data-state", "overdue");
  await expect(strip.getByText(/OVERDUE · LATE FEE ₹[\d,]+\/DAY/)).toBeVisible();
  await expect(strip.getByText(/Late fee ₹2,000/)).toBeVisible();
  await renter.screenshot({ path: `${SHOTS}/rental-strip-overdue-1440.png` });
  expect(await seriousAxe(renter)).toEqual([]);
});

test("after a rejection: the reason, and a way to carry on; after a partial approval: the lines turned down, with a swap", async ({ page }) => {
  test.setTimeout(240_000);
  const items = await makeTestItems(3);
  const c = await makeCreator("ACTIVE", "Carry");
  const rej = await makeBooking({ creatorId: c.id, itemIds: [items[0].id], status: "PENDING_APPROVAL", fromDays: 100, toDays: 102 });
  await db.booking.update({ where: { id: rej.id }, data: { status: "REJECTED", rejectionReason: "Booked for another shoot" } });
  const part = await makeBooking({ creatorId: c.id, itemIds: [items[1].id, items[2].id], status: "APPROVED", fromDays: 110, toDays: 112 });
  await db.bookingItem.updateMany({ where: { bookingId: part.id, itemId: items[2].id }, data: { lineStatus: "REJECTED" } });
  await signInAs(page, "CREATOR", { name: c.name });

  await page.goto(`/shoots/${rej.briefId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Not approved." })).toBeVisible();
  await expect(page.getByText("Booked for another shoot").first()).toBeVisible();
  await page.getByRole("button", { name: "Rebuild kit" }).click();
  await page.waitForURL((u) => /\/shoots\/[0-9a-f-]{36}$/.test(u.pathname) && !u.pathname.includes(rej.briefId!));
  await expect(page.getByRole("heading", { level: 1, name: "Your kit." })).toBeVisible();
  expect((await db.booking.findUniqueOrThrow({ where: { id: rej.id } })).status).toBe("REJECTED");

  await page.goto(`/shoots/${part.briefId}`);
  const notApproved = page.locator("[data-partial]");
  await expect(notApproved).toContainText(items[2].name);
  await expect(notApproved).not.toContainText(items[1].name);
  await page.screenshot({ path: `${SHOTS}/partial-approval-1440.png`, fullPage: true });
  await notApproved.getByRole("button", { name: "Swap item" }).click();
  await page.waitForURL((u) => /\/shoots\/[0-9a-f-]{36}$/.test(u.pathname) && !u.pathname.includes(part.briefId!));
  await expect(page.getByRole("heading", { level: 1, name: "Your kit." })).toBeVisible();
  const rows = page.locator("section[aria-labelledby='kit-h'] > ul > li");
  await expect(rows).toHaveCount(1); // only the turned-down line is replaced
  await expect(rows.first().locator("button.truncate")).not.toHaveText(items[2].name); // by something else the house can cover
  void rej;
});
