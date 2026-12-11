/**
 * Screenshots for stage reviews: 1440, 1024 and 390 wide. Usage:
 *   tsx scripts/shots.ts <stage-folder> <path>[=<name>] ... [--role CREATOR|HOUSE_ADMIN]
 * Waits for entrances to finish, scrolls the whole page once so scroll-driven reveals fire, then takes a full-page shot.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3100";
const args = process.argv.slice(2);
const roleIdx = args.indexOf("--role");
const role = roleIdx >= 0 ? args.splice(roleIdx, 2)[1] : null;
const [folder, ...targets] = args;
const SIZES = [[1440, 900], [1024, 768], [390, 844]] as const;

async function main() {
  fs.mkdirSync(`screenshots/${folder}`, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    if (role) {
      await page.goto(`${BASE}/login`);
      await page.getByLabel("Mobile number").fill(({ CREATOR: "9000000011", HOUSE_ADMIN: "9000000002", OPS: "9000000001", WAREHOUSE: "9000000003" } as Record<string, string>)[role] ?? "9000000011");
      await page.getByRole("button", { name: "Send code" }).click();
      await page.getByLabel("One-time code").fill("123456");
      await page.getByRole("button", { name: "Verify" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    }
    for (const t of targets) {
      const [path, name] = t.split("=");
      await page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 90_000 });
      await page.waitForTimeout(1200);
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < total; y += Math.round(h * 0.6)) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(160); }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(1400);
      const label = name ?? (path.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home");
      const file = `screenshots/${folder}/${label}-${w}.png`;
      await page.screenshot({ path: file, fullPage: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      console.log(`${file}${overflow ? "  OVERFLOWS SIDEWAYS" : ""}`);
    }
    await ctx.close();
  }
  await browser.close();
}
main();
