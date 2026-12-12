/**
 * tsx --conditions react-server scripts/import-ai-images.ts <map.json>
 * map.json: { "<gear family key>": "<image url>" }. Each picture is downloaded once and filed, labelled AI-generated,
 * as the cover of every catalogue model in that family. A model that already has an approved cover is left alone.
 */
try { process.loadEnvFile(".env.local"); } catch { /* env may already be set */ }
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { CATALOGUE } from "../prisma/demo-world";
import { modelKeyFor } from "../lib/gear-catalogue";
import { imageKeyFor } from "../lib/gear-models";
import { processImage } from "../lib/images/process";
import { gearStorage } from "../lib/services/gear-storage";
import { imageFiles } from "../lib/gear-image";

const db = new PrismaClient();
(async () => {
  const map = JSON.parse(fs.readFileSync(process.argv[2], "utf8")) as Record<string, string>;
  for (const [family, url] of Object.entries(map)) {
    const res = await fetch(url); if (!res.ok) { console.log(`${family}: download failed`); continue; }
    const p = await processImage(new Uint8Array(await res.arrayBuffer()), { minEdge: 800 });
    const models = CATALOGUE.filter((c) => imageKeyFor(c[0]) === family).map((c) => modelKeyFor(c[0])).filter((k): k is string => !!k);
    for (const key of models) {
      if (await db.gearImage.findFirst({ where: { modelKey: key, itemId: null, status: "APPROVED" } })) { console.log(`${key}: has a picture, skipped`); continue; }
      const id = crypto.randomUUID(), base = `${key}/${id}`, f = imageFiles(base);
      await Promise.all([gearStorage.put(f.w1600, p.w1600, "image/webp"), gearStorage.put(f.w640, p.w640, "image/webp"), gearStorage.put(`${base}-orig.${p.originalExt}`, p.original, "application/octet-stream")]);
      await db.gearImage.create({ data: { id, modelKey: key, storagePath: base, width: p.width, height: p.height, source: "AI", status: "APPROVED", approvedAt: new Date(), isCover: true, sortOrder: 0 } });
      console.log(`${key}: ← ${family}`);
    }
  }
  await db.$disconnect();
})();
