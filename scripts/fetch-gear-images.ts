/**
 * pnpm gear:fetch [model-key ...]
 * Looks for freely licensed pictures of each model on Wikimedia Commons and files up to three per model as PENDING_REVIEW.
 * Nothing is shown to customers until someone approves it at /inventory/images/review. Writes docs/gear-image-report.md.
 * Never touches any other site. Needs network access to commons.wikimedia.org and (unless GEAR_STORAGE=local) Supabase.
 */
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { GEAR_CATALOGUE } from "../lib/gear-catalogue";
import { pickCandidates, titleMatches, type CommonsPage } from "../lib/images/commons";
import { processImage } from "../lib/images/process";
import { gearStorage } from "../lib/services/gear-storage";
import { imageFiles } from "../lib/gear-image";

try { process.loadEnvFile(".env.local"); } catch { /* env may already be set */ }

const UA = "ShootStackGearFetcher/1.0 (rental catalogue pictures; contact via the repository owner)";
const API = "https://commons.wikimedia.org/w/api.php";
const db = new PrismaClient();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function search(term: string): Promise<CommonsPage[]> {
  const q = new URLSearchParams({
    action: "query", format: "json", generator: "search", gsrsearch: `${term} filetype:bitmap`, gsrnamespace: "6", gsrlimit: "20",
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiextmetadatafilter: "LicenseShortName|Artist|Credit", origin: "*",
  });
  const res = await fetch(`${API}?${q}`, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`Commons said ${res.status}`);
  const json = (await res.json()) as { query?: { pages?: Record<string, CommonsPage> } };
  return Object.values(json.query?.pages ?? {});
}

/** Wider searches for when the exact model has no free picture: the same product family, still by name. A reviewer checks every one. */
const FAMILY: Record<string, string[]> = {
  "sony-a7s-iii": ["Sony A7S", "Sony Alpha 7S", "Sony ILCE-7S"], "sony-fx3": ["Sony FX3", "Sony FX30", "Sony Cinema Line"],
  "smallhd-indie-7": ["SmallHD", "field monitor"], "atomos-ninja-v-plus": ["Atomos Ninja", "Atomos Shogun", "Atomos"],
  "tilta-cage-fx3": ["camera cage", "Tilta"], "smallrig-matte-box": ["matte box", "SmallRig"],
  "sony-fe-24-70-gm-ii": ["Sony 24-70", "Sony FE 24-70", "24-70mm f/2.8"], "sony-fe-16-35-gm": ["Sony 16-35", "FE 16-35"], "sony-fe-70-200-gm-ii": ["Sony 70-200", "FE 70-200"],
  "sony-fe-35-gm": ["Sony 35mm", "FE 35mm"], "sigma-18-35-art": ["Sigma 18-35", "Sigma Art lens"], "sigma-85-dg-dn": ["Sigma 85mm", "Sigma 85"],
  "tamron-28-75-g2": ["Tamron 28-75"], "samyang-12-t2-2": ["Samyang 12mm", "Samyang cine"], "tiffen-nd-set": ["neutral density filter", "ND filter"],
  "aputure-300d-ii": ["Aputure 300", "Aputure LS", "Aputure light"], "aputure-120d-ii": ["Aputure 120", "Aputure LS", "Aputure light"], "aputure-amaran-200x": ["Aputure Amaran", "Amaran"],
  "aputure-amaran-100x": ["Aputure Amaran", "Amaran"], "aputure-mc-pro-4": ["Aputure MC", "Aputure"], "godox-sl60w": ["Godox SL", "Godox"], "godox-vl300": ["Godox VL", "Godox"],
  "nanlite-forza-60b": ["Nanlite", "Nanlite Forza"], "nanlite-pavotube-ii-30x": ["PavoTube", "Nanlite"], "aputure-lightdome-ii": ["Light Dome", "Aputure Lantern", "softbox"],
  "manfrotto-nitrotech-612": ["Manfrotto tripod", "Manfrotto"], "kino-flo-diva-lite-415": ["Kino Flo"], "dji-rs-3-pro": ["DJI RS 3", "DJI Ronin RS"], "dji-rs-3": ["DJI RS 3", "DJI Ronin RS"],
  "dji-rs-4-pro": ["DJI RS 4", "DJI RS"], "dji-rsc-2": ["DJI RSC", "DJI Ronin-SC", "DJI Ronin"], "zhiyun-crane-4": ["Zhiyun Crane", "Zhiyun"], "zhiyun-weebill-3s": ["Zhiyun Weebill", "Zhiyun"],
  "dji-ronin-4d": ["DJI Ronin 4D", "DJI Ronin"], "sennheiser-mke-600": ["Sennheiser MKE", "Sennheiser shotgun"], "rode-ntg5": ["Rode NTG", "Rode shotgun"],
  "rode-wireless-pro": ["Rode Wireless", "Rode Wireless GO"], "dji-mic-2": ["DJI Mic", "DJI wireless microphone"], "zoom-h6": ["Zoom H6", "Zoom H5", "Zoom Handy Recorder"],
  "hollyland-mars-4k": ["Hollyland", "wireless video transmitter"],
};

async function main() {
  const only = process.argv.slice(2);
  const models = GEAR_CATALOGUE.filter((m) => !only.length || only.includes(m.key));
  const report: string[] = [];
  for (const m of models) {
    const existing = await db.gearImage.count({ where: { modelKey: m.key, itemId: null, source: "WIKIMEDIA" } });
    let found: ReturnType<typeof pickCandidates> = [];
    if (existing === 0) {
      for (const term of [...m.terms, ...(FAMILY[m.key] ?? [])]) {
        const pages = (await search(term).catch(() => [])).filter((p) => titleMatches(p.title, term));
        found = pickCandidates(pages, 3);
        if (found.length) break;
        await wait(400);
      }
    }
    const saved: string[] = [];
    for (const c of found) {
      if (await db.gearImage.findFirst({ where: { sourceUrl: c.pageUrl } })) continue;
      try {
        const res = await fetch(c.url, { headers: { "User-Agent": UA } });
        if (!res.ok) continue;
        const p = await processImage(new Uint8Array(await res.arrayBuffer()));
        const id = crypto.randomUUID(), base = `${m.key}/${id}`, f = imageFiles(base);
        await Promise.all([gearStorage.put(f.w1600, p.w1600, "image/webp"), gearStorage.put(f.w640, p.w640, "image/webp"), gearStorage.put(`${base}-orig.${p.originalExt}`, p.original, "application/octet-stream")]);
        await db.gearImage.create({ data: { id, modelKey: m.key, storagePath: base, width: p.width, height: p.height, source: "WIKIMEDIA", author: c.author, licence: c.licence, sourceUrl: c.pageUrl, status: "PENDING_REVIEW", sortOrder: saved.length } });
        saved.push(`${c.title.replace(/^File:/, "")} · ${c.author} · ${c.licence} · ${c.width}×${c.height} · ${c.pageUrl}`);
      } catch (e) { console.warn(`skip ${c.title}: ${(e as Error).message}`); }
      await wait(300);
    }
    const failed = found.length - saved.length;
    const line = existing ? [`already has ${existing} Wikimedia candidate(s)`] : saved;
    report.push(`### ${m.name} (\`${m.key}\`)\n\n${line.length ? line.map((l) => `- ${l}`).join("\n") : found.length ? `${found.length} found but none could be saved (${failed} failed): run again` : "NONE FOUND · NEEDS UPLOAD"}\n`);
    console.log(`${m.key}: ${existing ? "had " + existing : saved.length}`);
  }
  const body = `# Gear image report\n\nWritten by \`pnpm gear:fetch\` on ${new Date().toISOString().slice(0, 10)}. Source: Wikimedia Commons only; licences CC0, public domain, CC BY, CC BY-SA; long edge at least 1200 px. Every candidate is PENDING_REVIEW until someone approves it at \`/inventory/images/review\`. Where nothing was found, a teammate should photograph the unit and upload it in Add item or Edit item.\n\n${report.join("\n")}`;
  fs.writeFileSync("docs/gear-image-report.md", body);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
