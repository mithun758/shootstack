import { test, expect, type Page } from "@playwright/test";
import { addDays, format } from "date-fns";
import fs from "node:fs";
import { cleanup, db, makeCreator, seriousAxe, signInAs } from "./helpers";

/** The renter's whole story: a brief in, a kit out, dates, an order, and a tracker that moves when the house acts. */
const W = Number(process.env.E2E_W ?? 1440);
const SHOTS = process.env.E2E_SHOTS ?? "screenshots/redesign-3";
test.use({ viewport: { width: W, height: W < 600 ? 844 : W < 1200 ? 768 : 900 } });

const shot = async (page: Page, name: string) => { await page.waitForTimeout(900); await page.screenshot({ path: `${SHOTS}/${name}-${W}.png`, fullPage: true }); };
test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); await cleanup(); });
test.afterAll(async () => { await cleanup(); await db.$disconnect(); });

async function pickDate(page: Page, d: Date) {
  for (let i = 0; i < 6; i++) {
    const btn = page.getByRole("button", { name: format(d, "d MMMM"), exact: true });
    if (await btn.count()) { await btn.click(); return; }
    await page.getByRole("button", { name: "Next month" }).click();
  }
  throw new Error(`could not find ${format(d, "d MMMM")} in the calendar`);
}

test("brief in, kit out, dates, order placed, and the tracker follows the house", async ({ page }) => {
  test.setTimeout(420_000);
  const c = await makeCreator("ACTIVE", "Renter");
  await signInAs(page, "CREATOR", { name: c.name });

  // 01 Brief
  await page.goto("/brief");
  await expect(page.getByRole("heading", { level: 1, name: "Drop the brief." })).toBeVisible();
  await expect(page.locator("[data-meta]").first()).toBeAttached();
  await shot(page, "01-brief");
  expect(await seriousAxe(page)).toEqual([]);

  // 02 Reading: the demo brief is read, one field at a time
  await page.getByRole("button", { name: /Aurora serum launch/ }).click();
  await expect(page).toHaveURL(/\/shoots\/[0-9a-f-]+\?reading=1/);
  await expect(page.getByRole("heading", { level: 1, name: "Reading." })).toBeVisible();
  const field = (k: string) => page.locator(`[data-field="${k}"]`);
  await expect(field("days")).toContainText("2 days");
  await shot(page, "02-reading-mid");
  await expect(field("location")).toContainText("Indiranagar");
  await expect(field("light")).toContainText("Studio lighting");
  await expect(field("deliverables")).toContainText("3 reels");
  const next = page.getByRole("button", { name: "See your kit" });
  await expect(next).toBeEnabled({ timeout: 15_000 });
  await shot(page, "02-reading-done");

  // 03 Kit: built from the brief, with a live total
  await next.click();
  await expect(page.getByRole("heading", { level: 1, name: "Your kit." })).toBeVisible();
  const rows = page.locator('ul[aria-hidden="false"], section[aria-labelledby="kit-h"] > ul > li');
  await expect(rows).toHaveCount(6); // the product template: 1 camera, 2 lenses, 3 lights
  const perDay = await page.locator('span.fig[aria-label^="₹"]').first().getAttribute("aria-label");
  await shot(page, "03-kit");

  // swap: the row changes at once and the total follows; it is saved in the background
  const first = rows.first();
  const before = await first.locator("button.truncate").first().innerText();
  await first.getByRole("button", { name: /^Swap / }).click();
  const options = first.getByRole("list", { name: /^Swap .* for$/ }).getByRole("button");
  await shot(page, "03-kit-swap");
  await options.first().click();
  await expect(page.locator("section[aria-labelledby='kit-h'] > ul").getByText(before, { exact: true })).toHaveCount(0);
  await expect.poll(async () => page.locator('span.fig[aria-label^="₹"]').first().getAttribute("aria-label")).not.toBe(perDay);
  await expect(page.locator("section[aria-labelledby='kit-h']")).toHaveAttribute("data-saving", "false", { timeout: 60_000 }); // the save follows the screen
  await page.reload({ waitUntil: "load" }); // and nothing was lost
  await expect(page.getByRole("heading", { level: 1, name: "Your kit." })).toBeVisible();
  await expect(rows).toHaveCount(6);
  await expect(page.locator("section[aria-labelledby='kit-h'] > ul").getByText(before, { exact: true })).toHaveCount(0);

  // 04 Dates and checkout
  await page.getByRole("button", { name: "Continue to dates" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pick the days." })).toBeVisible();
  const from = addDays(new Date(), 70), to = addDays(from, 2);
  await pickDate(page, from); await pickDate(page, to);
  await expect(page.getByText(/Return .* · 2 days/)).toBeVisible();
  await page.getByText("Pay now", { exact: true }).click();
  await shot(page, "04-dates");
  expect(await seriousAxe(page)).toEqual([]);

  // 05 Order placed
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Order placed." })).toBeVisible({ timeout: 30_000 });
  const code = await page.getByTestId("order-code").locator("p.display").innerText();
  expect(code).toMatch(/^SS-[A-Z0-9]{5}$/);
  await expect(page.getByRole("listitem", { name: /Placed, done/ }).or(page.locator("li[aria-current=step]"))).toBeVisible();
  await shot(page, "05-placed");

  // 06 Tracker: the house approves (as the audit trail would show it) and the page follows by itself
  const b = await db.booking.findFirstOrThrow({ where: { code } });
  await db.$transaction([
    db.booking.update({ where: { id: b.id }, data: { status: "APPROVED", quotePaise: 1_000_000 } }),
    db.bookingItem.updateMany({ where: { bookingId: b.id }, data: { lineStatus: "APPROVED" } }),
    db.auditLog.create({ data: { actorId: b.creatorId, action: "booking.approve", entity: "Booking", entityId: b.id } }),
  ]);
  await expect(page.getByRole("heading", { level: 1, name: "Approved." })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("li[aria-current=step]")).toContainText("Funded");
  await shot(page, "06-tracker-approved");
  expect(await seriousAxe(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});
