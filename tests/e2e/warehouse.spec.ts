import { test, expect, type Page } from "@playwright/test";
import { cleanup, db, makeCreator, makeFunded, makeTestItems, noOverflow, seriousAxe, signInAs } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });
test.afterAll(async () => { await cleanup(); await db.$disconnect(); });

async function setup(n = 3) {
  const creator = await makeCreator("ACTIVE", "Packer");
  const items = await makeTestItems(n);
  await db.item.updateMany({ where: { id: { in: items.map((i) => i.id) } }, data: { bin: "T1-01" } });
  const b = await makeFunded({ creatorId: creator.id, itemIds: items.map((i) => i.id), ready: false });
  return { creator, items, b, code: (i: number) => `E2EQR-${items[i].name.split(" ").pop()}`.toUpperCase() };
}
const qr = (i: { qrCode: string }) => i.qrCode;
async function openJob(page: Page, code: string) {
  await page.goto("/w");
  await expect(page.getByRole("heading", { level: 1, name: "Tasks." })).toBeVisible();
  const row = page.locator("[data-job]", { hasText: code }).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await row.getByRole("link").first().click();
  await page.waitForURL(/\/w\/jobs\/[0-9a-f-]{36}$/);
}
async function scan(page: Page, code: string) {
  await page.getByLabel("OR TYPE THE CODE UNDER THE QR", { exact: false }).fill(code);
  await page.getByRole("button", { name: "Check code" }).click();
}

test("tasks are in sections; the job brief says what each scan will do before anything is scanned", async ({ page }) => {
  const s = await setup(3);
  await signInAs(page, "WAREHOUSE");
  await page.goto("/w");
  const row = page.locator("[data-job]", { hasText: s.b.code }).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await expect(row).toContainText("PICK"); await expect(row).toContainText("UNCLAIMED");
  await expect(row.locator("img, svg").first()).toBeVisible(); // kit thumbnails
  await expect(page.locator('[data-section="NOW"]')).toBeVisible();
  await expect(page.locator('[data-section="DONE"]')).toContainText("DONE TODAY");
  expect(await seriousAxe(page)).toEqual([]);
  await noOverflow(page, "tasks at 390");
  await row.getByRole("link").first().click();
  await expect(page.locator("[data-order-code]")).toHaveText(s.b.code);
  const when = page.locator("[data-when-you-scan] li");
  await expect(when).toHaveCount(3);
  await expect(when.nth(0)).toContainText("marked picked and reserved to this order");
  await expect(when.nth(1)).toContainText("is notified as each item is packed");
  await expect(when.nth(2)).toContainText("When all 3 are scanned, the order becomes READY");
  await expect(page.locator("[data-brief-lines] [data-line]")).toHaveCount(3);
  await expect(page.getByText("BIN T1-01").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Start scanning" })).toBeVisible();
  expect(await seriousAxe(page)).toEqual([]);
  await page.screenshot({ path: "screenshots/stage-4c/job-brief-390.png", fullPage: true });
});

test("scanning: a result sheet for each pick, the three errors explained, and a finished job that says who was told", async ({ page }) => {
  const s = await setup(3);
  const other = await setup(1); // someone else's order, for the wrong-order refusal
  const repair = (await makeTestItems(1))[0]; await db.item.update({ where: { id: repair.id }, data: { status: "UNDER_REPAIR" } });
  await signInAs(page, "WAREHOUSE");
  await openJob(page, s.b.code);
  await page.getByRole("link", { name: "Start scanning" }).click();
  await expect(page.getByRole("heading", { name: "Scan the shelf." })).toBeVisible();
  await expect(page.locator("[data-pick-progress]")).toContainText("0 / 3 SCANNED");

  // Wrong order: says whose it is and when.
  await scan(page, qr(other.items[0]));
  await expect(page.locator('[data-sheet="error"]')).toContainText(/BELONGS TO .+ · PICKUP \d+ [A-Z]{3}/);
  await page.screenshot({ path: "screenshots/stage-4c/scan-error-390.png" });
  await page.getByRole("button", { name: "Scan again" }).click();
  // Not in the system.
  await scan(page, "NOT-A-LABEL");
  await expect(page.locator('[data-sheet="error"]')).toContainText("Not in the system");
  await page.getByRole("button", { name: "Scan again" }).click();
  // Under repair.
  await scan(page, qr(repair));
  await expect(page.locator('[data-sheet="error"]')).toContainText(/under repair/i);
  await page.getByRole("button", { name: "Scan again" }).click();

  // A good pick.
  await scan(page, qr(s.items[0]));
  const ok = page.locator('[data-sheet="ok"]');
  await expect(ok).toContainText(s.items[0].name);
  await expect(ok.locator("[data-result-line]")).toContainText(/PICKED · \d+:\d+ [AP]M · BIN T1-01 CLEARED/);
  await expect(ok.locator("[data-next]")).toContainText("NEXT · SCAN");
  await page.screenshot({ path: "screenshots/stage-4c/scan-result-390.png" });
  await page.getByRole("button", { name: "Scan next" }).click();
  await expect(page.locator("[data-pick-progress]")).toContainText("1 / 3 SCANNED");
  // Already scanned.
  await scan(page, qr(s.items[0]));
  await expect(page.locator('[data-sheet="error"]')).toContainText("already scanned");
  await page.getByRole("button", { name: "Scan again" }).click();

  await scan(page, qr(s.items[1])); await page.getByRole("button", { name: "Scan next" }).click();
  await scan(page, qr(s.items[2]));
  await page.waitForURL(/\/done$/, { timeout: 30_000 });
  await expect(page.locator("[data-job-complete]")).toContainText("PICK · DONE");
  await expect(page.locator("[data-job-complete]")).toContainText("SCANNED · 3");
  await expect(page.locator("[data-notified]")).toContainText(/CUSTOMER NOTIFIED AT \d+:\d+ [AP]M/);
  await page.screenshot({ path: "screenshots/stage-4c/job-complete-390.png", fullPage: true });
  // The order is READY (packed) and the handover waits for the customer.
  const b = await db.booking.findUniqueOrThrow({ where: { id: s.b.id } }); expect(b.packedAt).not.toBeNull();
  await page.goto("/w");
  const ho = page.locator("[data-job][data-type=HANDOVER]", { hasText: s.b.code });
  await expect(ho).toContainText("WAITING FOR CUSTOMER · PICKUP SLOT");
  // The Me tab shows it with its timeline.
  await page.goto("/w/me");
  await page.locator(`[data-history-job]`).first().locator("summary").click();
  await expect(page.locator("[data-history]")).toContainText("Scanned");
});

test("a handover stays blocked until the customer has chosen a slot, and then opens", async ({ page }) => {
  const s = await setup(1);
  await signInAs(page, "WAREHOUSE");
  await page.goto("/w");
  await expect(page.locator("[data-job]", { hasText: s.b.code }).first()).toBeVisible({ timeout: 20_000 });
  // Pick it through the app, so the order is packed.
  await openJob(page, s.b.code); await page.getByRole("link", { name: "Start scanning" }).click();
  await scan(page, qr(s.items[0])); await page.waitForURL(/\/done$/, { timeout: 30_000 });
  // At the counter: the existing handover flow refuses.
  await page.goto(`/scan?booking=${s.b.id}&phase=PICKUP`);
  await page.getByRole("button", { name: /Scan next item/ }).click();
  await page.getByLabel(/type the code/i).fill(qr(s.items[0])); await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText(/WAITING FOR CUSTOMER · PICKUP SLOT/)).toBeVisible({ timeout: 15_000 });
  // The customer chooses a slot.
  const slot = new Date(); slot.setUTCMinutes(Math.ceil((slot.getUTCMinutes() + 31) / 15) * 15, 0, 0);
  await db.booking.update({ where: { id: s.b.id }, data: { pickupSlot: slot, pickupCode: `E${Math.random().toString(36).slice(2, 7).toUpperCase()}` } });
  await page.goto("/w");
  await expect(page.locator("[data-job][data-type=HANDOVER]", { hasText: s.b.code })).not.toContainText("WAITING FOR CUSTOMER", { timeout: 20_000 });
});

test("a different model goes to the house, and an unblock needs the house too", async ({ browser, page }) => {
  const s = await setup(1);
  const spare = (await makeTestItems(1))[0];
  await signInAs(page, "WAREHOUSE");
  await openJob(page, s.b.code); await page.getByRole("link", { name: "Start scanning" }).click();
  await scan(page, qr(spare));
  await expect(page.locator('[data-sheet="error"]')).toContainText(/not part of/);
  await page.getByRole("button", { name: "SUBSTITUTE ITEM" }).or(page.getByText("SUBSTITUTE ITEM")).first().click();
  await expect(page.locator("[data-substitute-form]")).toBeVisible();
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText(/Sent to the house/)).toBeVisible();

  const admin = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await signInAs(admin, "HOUSE_ADMIN");
  await admin.goto("/warehouse-desk");
  const prop = admin.locator("[data-proposal]", { hasText: s.b.code });
  await expect(prop).toContainText(`→`); await expect(prop).toContainText("PRICE");
  await prop.getByRole("button", { name: "Approve" }).click();
  await expect(admin.locator("[data-proposal]", { hasText: s.b.code })).toContainText("WAITING FOR THE CUSTOMER");
  await admin.context().close();

  // A reported problem blocks the job until the house resolves it.
  await page.getByRole("button", { name: "Scan again" }).click().catch(() => {});
  await page.reload();
  await page.getByLabel("OR TYPE THE CODE UNDER THE QR", { exact: false }).fill(qr(s.items[0]));
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.locator('[data-sheet="error"]')).toContainText(/change waiting/i);
  await page.getByText("REPORT A PROBLEM").click();
  await page.getByRole("button", { name: "Report and block" }).click();
  await page.waitForURL(/\/w\/jobs\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(page.locator("[data-blocked]")).toContainText("BLOCKED");
  const admin2 = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await signInAs(admin2, "HOUSE_ADMIN"); await admin2.goto("/warehouse-desk");
  await admin2.locator("[data-blocked-job]", { hasText: s.b.code }).getByRole("button", { name: "Resolve and unblock" }).click();
  await expect(admin2.locator("[data-blocked-job]", { hasText: s.b.code })).toHaveCount(0, { timeout: 15_000 });
  await admin2.context().close();
});

test("only the warehouse can open the app: a renter and an admin get a 404", async ({ browser }) => {
  for (const role of ["CREATOR", "HOUSE_ADMIN"] as const) {
    const p = await (await browser.newContext()).newPage();
    await signInAs(p, role);
    expect((await p.goto("/w"))?.status()).toBe(404);
    expect((await p.goto("/w/me"))?.status()).toBe(404);
    await p.context().close();
  }
  const p = await (await browser.newContext()).newPage();
  await p.goto("/w"); await expect(p).toHaveURL(/\/login\?next=%2Fw/);
  await p.context().close();
});
