/** Viewport screenshots of each landing section, at the three review widths. Usage: tsx scripts/shots-landing.ts <folder> [width ...] */
import { chromium } from "@playwright/test";
import fs from "node:fs";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3100";
const [folder, ...ws] = process.argv.slice(2);
const SIZES: [number, number][] = ws.length ? ws.map((w) => [Number(w), Number(w) < 600 ? 844 : Number(w) < 1200 ? 768 : 900]) : [[1440, 900], [1024, 768], [390, 844]];

async function main() {
  fs.mkdirSync(`screenshots/${folder}`, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90_000 });
    await page.waitForTimeout(2200);
    const shot = (n: string) => page.screenshot({ path: `screenshots/${folder}/${n}-${w}.png` });
    await shot("1-hero");
    const to = async (sel: string, off = 0) => { await page.evaluate(([s, o]) => { const el = document.querySelector(s as string) as HTMLElement; window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + (o as number)); }, [sel, off]); await page.waitForTimeout(1700); };
    await to("#proof"); await shot("2-proof");
    for (const [i, f] of [0.02, 0.3, 0.55, 0.8, 0.97].entries()) {
      await page.evaluate((fr) => { const el = document.querySelector("#how") as HTMLElement; window.scrollTo(0, el.offsetTop + (el.offsetHeight - window.innerHeight) * fr); }, f);
      await page.waitForTimeout(1300); await shot(`3-how-${i + 1}`);
    }
    await to("#passport"); await shot("4-passport");
    await to("#kits"); await shot("5-kits-product");
    for (const k of ["interview", "travel vlog", "food"]) { await page.locator(`[data-kit="${k}"]`).click(); await page.waitForTimeout(1100); await shot(`5-kits-${k.replace(" ", "-")}`); }
    await to("#specs"); await shot("6-specs");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(1800); await shot("7-close");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    console.log(`${w}: done${overflow ? "  OVERFLOWS SIDEWAYS" : ""}`);
    await ctx.close();
  }
  await browser.close();
}
main();
