/** One-off and safe to repeat: gives every item that has none its model key, from the catalogue by name. pnpm tsx scripts/backfill-model-keys.ts */
try { process.loadEnvFile(".env.local"); } catch { /* env may already be set */ }
import { PrismaClient } from "@prisma/client";
import { modelKeyFor } from "../lib/gear-catalogue";
const db = new PrismaClient();
(async () => {
  const items = await db.item.findMany({ where: { modelKey: null }, select: { id: true, name: true } });
  let n = 0;
  for (const i of items) { const k = modelKeyFor(i.name); if (k) { await db.item.update({ where: { id: i.id }, data: { modelKey: k } }); n++; } }
  console.log(`${n} of ${items.length} items given a model key`);
  await db.$disconnect();
})();
