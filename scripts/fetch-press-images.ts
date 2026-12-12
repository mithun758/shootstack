/**
 * pnpm tsx --conditions react-server scripts/fetch-press-images.ts [model-key ...]
 * Finds each model's official product page (a web search limited to the brand's own domain), reads the page's main
 * product image (og:image) and files it as an APPROVED picture credited to the manufacturer, linking to the page.
 * The owner approved using manufacturer press images for the pilot; they are copyrighted by their makers.
 */
try { process.loadEnvFile(".env.local"); } catch { /* env may already be set */ }
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { GEAR_CATALOGUE } from "../lib/gear-catalogue";
import { processImage } from "../lib/images/process";
import { gearStorage } from "../lib/services/gear-storage";
import { imageFiles } from "../lib/gear-image";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17 Safari/605.1.15";
const db = new PrismaClient();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BRAND_HOST: Record<string, string[]> = {
  Sony: ["sony"], SmallHD: ["smallhd"], Atomos: ["atomos"], Tilta: ["tilta"], SmallRig: ["smallrig"], Sigma: ["sigma"], Tamron: ["tamron"], Samyang: ["samyang", "rokinon"], Tiffen: ["tiffen"],
  Aputure: ["aputure", "amaran"], Godox: ["godox"], Nanlite: ["nanlite"], Manfrotto: ["manfrotto"], "Kino Flo": ["kinoflo"], DJI: ["dji"], Zhiyun: ["zhiyun"], Sennheiser: ["sennheiser"],
  Rode: ["rode"], Zoom: ["zoom"], Hollyland: ["hollyland"],
};

async function search(q: string): Promise<string[]> {
  const html = await (await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, { headers: { "User-Agent": UA } })).text();
  return [...html.matchAll(/result__a" href="[^"]*uddg=([^&"]+)/g)].map((m) => decodeURIComponent(m[1]));
}
const meta = (html: string, prop: string) => html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, "i"))?.[1] ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, "i"))?.[1] ?? null;

async function main() {
  const only = process.argv.slice(2);
  const report: string[] = [];
  for (const m of GEAR_CATALOGUE.filter((g) => !only.length || only.includes(g.key))) {
    if (await db.gearImage.findFirst({ where: { modelKey: m.key, itemId: null, status: "APPROVED" } })) { console.log(`${m.key}: already has a picture`); continue; }
    const hosts = BRAND_HOST[m.brand] ?? [m.brand.toLowerCase()];
    let done = false;
    for (const q of [`${m.terms[0]} official product page`, `${m.brand} ${m.name} product`]) {
      const urls = (await search(q).catch(() => [])).filter((u) => hosts.some((h) => new URL(u).hostname.includes(h)) && !/\.pdf($|\?)/i.test(u));
      for (const page of urls.slice(0, 3)) {
        try {
          const html = await (await fetch(page, { headers: { "User-Agent": UA } })).text();
          const img = meta(html, "og:image") ?? meta(html, "twitter:image");
          if (!img) continue;
          const src = new URL(img, page).toString();
          const res = await fetch(src, { headers: { "User-Agent": UA, Referer: page } });
          if (!res.ok) continue;
          const p = await processImage(new Uint8Array(await res.arrayBuffer()), { minEdge: 500 }).catch((e) => { console.log("  rejected:", e.message); return null; });
          if (!p) continue;
          const id = crypto.randomUUID(), base = `${m.key}/${id}`, f = imageFiles(base);
          await Promise.all([gearStorage.put(f.w1600, p.w1600, "image/webp"), gearStorage.put(f.w640, p.w640, "image/webp"), gearStorage.put(`${base}-orig.${p.originalExt}`, p.original, "application/octet-stream")]);
          await db.gearImage.create({ data: { id, modelKey: m.key, storagePath: base, width: p.width, height: p.height, source: "PRESS", author: m.brand, licence: "Manufacturer press image", sourceUrl: page, status: "APPROVED", approvedAt: new Date(), isCover: true, sortOrder: 0 } });
          report.push(`- ${m.name}: ${page}`); console.log(`${m.key}: ${page}`); done = true; break;
        } catch { /* next candidate */ }
        await wait(300);
      }
      if (done) break;
      await wait(500);
    }
    if (!done) { report.push(`- ${m.name}: NONE FOUND`); console.log(`${m.key}: none`); }
    await wait(500);
  }
  fs.appendFileSync("docs/gear-image-report.md", `\n## Manufacturer press images (${new Date().toISOString().slice(0, 10)})\n\n${report.join("\n")}\n`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
