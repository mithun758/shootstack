import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";

const SHOTS = "screenshots/milestone-1";
const roles = [
  { role: "CREATOR", home: "/shoots", heading: "Your shoots", theme: "dark" },
  { role: "HOUSE_ADMIN", home: "/today", heading: "Today", theme: "dark" },
  { role: "WAREHOUSE", home: "/scan", heading: "Scan mode", theme: "light" },
  { role: "OPS", home: "/kyc-queue", heading: "KYC queue", theme: "dark" },
  { role: "AGENCY", home: "/agency", heading: "Agency", theme: "dark" },
] as const;

async function signIn(page: Page, role: string) {
  await page.goto("/login");
  await page.locator(`section[aria-labelledby="r-${role}"] button`).first().click();
  await page.waitForURL((u) => u.pathname !== "/login");
}

test.beforeAll(() => fs.mkdirSync(SHOTS, { recursive: true }));

for (const r of roles) {
  test(`${r.role} signs in and lands on a styled home`, async ({ page }) => {
    await signIn(page, r.role);
    await expect(page).toHaveURL(new RegExp(`${r.home}$`));
    await expect(page.getByRole("heading", { level: 1, name: r.heading })).toBeVisible();
    await expect(page.locator('div[data-theme="light"]')).toHaveCount(r.theme === "light" ? 1 : 0);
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

test("guards: signed out and wrong role are redirected", async ({ page }) => {
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, "CREATOR");
  await page.goto("/today");
  await expect(page).toHaveURL(/\/shoots$/);
  await page.goto("/scan");
  await expect(page).toHaveURL(/\/shoots$/);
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
    await expect(page.getByRole("heading", { name: "Components in every state" })).toHaveCount(2);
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
