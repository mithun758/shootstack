import { test, expect } from "@playwright/test";
import { signInAs, seriousAxe, noOverflow } from "./helpers";

test("the rack is public: models, counts, filters and an availability line on every entry", async ({ page }) => {
  await page.goto("/gear");
  await expect(page.getByRole("heading", { level: 1, name: "The rack." })).toBeVisible();
  await expect(page.locator("[data-rack-count]")).toContainText(/\d+ MODELS · \d+ UNITS AVAILABLE/);
  const first = page.locator("[data-model]").first();
  await expect(first.locator("[data-availability]")).toContainText(/IN STOCK|NONE IN STOCK/);
  await expect(first).toContainText(/₹[\d,]+ \/ DAY/);
  await page.getByRole("link", { name: "CAMERAS" }).click();
  await expect(page).toHaveURL(/\/gear\/cameras/);
  await expect(page.locator("[data-model]").first()).toBeVisible();
  await page.getByRole("searchbox", { name: "Search the rack" }).fill("FX3");
  await expect(page.locator("[data-model]")).toHaveCount(1);
  expect(await seriousAxe(page)).toEqual([]);
});

test("a date range changes every availability badge", async ({ page }) => {
  await page.goto("/gear/lighting");
  const before = await page.locator("[data-availability]").first().innerText();
  expect(before).toMatch(/IN STOCK/);
  const d = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await page.goto(`/gear/lighting?from=${d(20)}&to=${d(22)}`);
  const badges = await page.locator("[data-availability]").allInnerTexts();
  expect(badges.length).toBeGreaterThan(0);
  for (const b of badges) expect(b).toMatch(/\d+ OF \d+ FREE · \d+–\d+ [A-Z]{3}|BOOKED/);
  expect(badges[0]).not.toBe(before);
});

test("the model page shows the gallery or a drawing, specs, a 30-day calendar and what is often rented with it", async ({ page }) => {
  await page.goto("/gear/item/sony-fx3");
  await expect(page.getByRole("heading", { level: 1, name: /Sony FX3/ })).toBeVisible();
  await expect(page.locator("[data-gallery]")).toBeVisible();
  await expect(page.locator("[data-calendar] [data-day]")).toHaveCount(30);
  await expect(page.locator("[data-often-with] li")).toHaveCount(3);
  await expect(page.locator("[data-live-price]")).toContainText("/ DAY");
  const d = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await page.goto(`/gear/item/sony-fx3?from=${d(30)}&to=${d(33)}`);
  await expect(page.locator("[data-range-price]")).toContainText("FOR 3 DAYS");
  expect((await page.goto("/gear/item/no-such-model"))?.status()).toBe(404);
  expect(await seriousAxe(page.context().pages()[0])).toEqual([]);
});

test("a renter builds a kit from the rack, reviews it, places the order, and the house sees it", async ({ page }) => {
  await signInAs(page, "CREATOR", { name: "Ananya" });
  await page.goto("/gear/lighting");
  await page.locator('[data-add-to-kit="aputure-300d-ii"]').click();
  await page.locator('[data-add-to-kit="aputure-120d-ii"]').click();
  const tray = page.locator("[data-kit-tray]");
  await expect(tray).toContainText("YOUR KIT"); await expect(tray.locator("[data-tray-total]")).toContainText("2 ITEMS");
  await tray.getByRole("button", { name: "Review kit" }).click();
  await page.waitForURL(/\/shoots\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1, name: /Your\s*kit/ })).toBeVisible();
  const rows = page.locator("[data-requirement]");
  await expect(rows.first()).toBeVisible();
  await expect(page.getByText("Aputure 300d II").first()).toBeVisible();
  // Both were asked for, so both are must-include: in the kit, or said out loud when the house does not stock one. Never dropped silently.
  await expect.poll(async () => (await page.locator("[data-requested]").count()) + (await page.locator("[data-missing]").count())).toBe(2);
  await expect(page.locator('[data-requirement="items"]')).toHaveAttribute("data-origin", "ENTERED");
  await expect(page.locator('[data-requirement="city"]')).toHaveAttribute("data-origin", "ASSUMED");
});

test("a logged-out visitor builds a kit, signs in, and the kit is made for them", async ({ page }) => {
  await page.goto("/gear/audio");
  await page.locator("[data-add-to-kit]").first().click();
  await page.locator("[data-kit-tray]").getByRole("button", { name: "Review kit" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  const { signInWithPhone, phoneFor } = await import("./helpers");
  await signInWithPhone(page, await phoneFor("CREATOR", { name: "Ananya" }), new URL(page.url()).searchParams.get("next") ?? undefined);
  await page.waitForURL(/\/shoots\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await expect(page.locator("[data-requirements]")).toBeVisible();
});

test("mobile: a tray strip at the foot, no overflow", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
  await page.goto("/gear");
  await page.locator("[data-add-to-kit]").first().click();
  await expect(page.locator("[data-kit-tray-mobile]")).toBeVisible();
  await noOverflow(page, "rack at 390");
  await ctx.close();
});

test("a brief added later turns into suggested rows the renter can accept or dismiss", async ({ page }) => {
  await signInAs(page, "CREATOR", { name: "Ananya" });
  await page.goto("/gear/audio");
  await page.locator("[data-add-to-kit]").first().click();
  await page.locator("[data-kit-tray]").getByRole("button", { name: "Review kit" }).click();
  await page.waitForURL(/\/shoots\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await page.getByRole("button", { name: /ADD A BRIEF/ }).click();
  await page.getByLabel("Paste the brief").fill("Two-day product launch shoot in Bengaluru for a skincare serum. Studio lighting, hero shot and texture close-ups. Deliver 4K video and stills.");
  await page.getByRole("button", { name: "Suggest items" }).click();
  const suggested = page.locator("[data-suggested]");
  await expect(suggested.first()).toBeVisible({ timeout: 30_000 });
  const n = await suggested.count();
  await page.getByRole("button", { name: /^Dismiss / }).first().click();
  await expect(suggested).toHaveCount(n - 1);
  await page.getByRole("button", { name: /^Accept / }).first().click();
  await expect(suggested).toHaveCount(n - 2);
});
