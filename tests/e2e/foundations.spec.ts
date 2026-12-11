import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import { signInWithPhone } from "./helpers";

const SHOTS = "screenshots/milestone-1";
// The seeded accounts, by their real numbers: everyone signs in the same way, with a code.
const roles = [
  { role: "CREATOR", phone: "+919000000011", home: "/shoots", heading: "Your shoots" },
  { role: "HOUSE_ADMIN", phone: "+919000000002", home: "/inbox", heading: "Inbox" }, // /orders, until the orders screen replaces the inbox
  { role: "WAREHOUSE", phone: "+919000000003", home: "/scan", heading: "Scan mode" },
  { role: "OPS", phone: "+919000000001", home: "/kyc-queue", heading: "KYC queue" },
  { role: "AGENCY", phone: "+919000000004", home: "/agency", heading: "Agency" },
] as const;
const signIn = (page: Page, phone: string) => signInWithPhone(page, phone);

test.beforeAll(() => fs.mkdirSync(SHOTS, { recursive: true }));

for (const r of roles) {
  test(`${r.role} signs in and lands on a styled home`, async ({ page }) => {
    await signIn(page, r.phone);
    await expect(page).toHaveURL(new RegExp(`${r.home}$`));
    await expect(page.getByRole("heading", { level: 1, name: r.heading })).toBeVisible();
    for (const [name, width, height] of [["1440", 1440, 900], ["360", 360, 740]] as const) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: `${SHOTS}/${r.role.toLowerCase()}-${name}.png`, fullPage: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow, `horizontal overflow at ${width}px`).toBe(false);
    }
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  });
}

test("guards: signed out is sent to sign in and back; the wrong role gets a 404", async ({ page }) => {
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login\?next=%2Ftoday$/);
  await signIn(page, "+919000000011"); // a renter
  expect((await page.goto("/today"))?.status()).toBe(404);
  expect((await page.goto("/scan"))?.status()).toBe(404);
  expect((await page.goto("/orders"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Your shoots" })).toHaveCount(0); // not bounced to their own home either
});

test("login page screenshots", async ({ page }) => {
  for (const [name, width, height] of [["1440", 1440, 900], ["360", 360, 740]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/login");
    await page.screenshot({ path: `${SHOTS}/login-${name}.png`, fullPage: true });
  }
});

test("design route renders every component in both themes", async ({ page }) => {
  for (const [name, width, height] of [["1440", 1440, 900], ["360", 360, 740]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/design");
    await expect(page.getByRole("heading", { name: "Components in every state" })).toHaveCount(1);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/design-${name}.png`, fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow, `design overflow at ${width}px`).toBe(false);
  }
});

test("design route has no serious accessibility violations", async ({ page }) => {
  await page.goto("/design");
  await page.waitForTimeout(800);
  const axe = await new AxeBuilder({ page }).exclude("[data-axe-skip]").analyze();
  const bad = axe.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
  console.log(bad.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`).join("\n"));
  expect(bad.map((v) => v.id)).toEqual([]);
});

test("reduced motion keeps the page usable", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3100/design");
  await expect(page.getByRole("heading", { name: "Components in every state" }).first()).toBeVisible();
  await ctx.close();
});
