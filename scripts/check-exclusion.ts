import { PrismaClient } from "@prisma/client";
const db = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });
class Rollback extends Error {}
async function main() {
  const results: string[] = [];
  try {
    await db.$transaction(async (tx) => {
      const h = await tx.rentalHouse.create({ data: { name: "t", address: "t", pickupLocation: "t" } });
      const it = await tx.item.create({ data: { houseId: h.id, name: "t", category: "LENS", serial: "T1", valueInrPaise: 1, dayRateInrPaise: 1, depositRuleType: "FIXED", depositRuleAmount: 1, qrCode: "qr-test-" + Date.now() } });
      const ins = (s: string, e: string) => tx.$executeRawUnsafe(`INSERT INTO "ItemReservation"(id,"itemId","bookingId",period) VALUES (gen_random_uuid(),$1::uuid,gen_random_uuid(),tstzrange($2::timestamptz,$3::timestamptz,'[)'))`, it.id, s, e);
      await ins("2026-12-20T00:00:00Z", "2026-12-22T04:00:00Z");
      results.push("first insert ok");
      await tx.$executeRawUnsafe(`SAVEPOINT a`);
      try { await ins("2026-12-22T03:59:00Z", "2026-12-24T00:00:00Z"); results.push("FAIL: overlap accepted"); }
      catch (e) { results.push("overlap rejected: " + (/23P01|exclusion/i.test(String(e)) ? "exclusion violation" : String(e).slice(0, 120))); await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT a`); }
      await ins("2026-12-22T04:00:00Z", "2026-12-24T00:00:00Z");
      results.push("touching range accepted");
      throw new Rollback();
    });
  } catch (e) { if (!(e instanceof Rollback)) throw e; }
  console.log(results.join("\n"));
}
main().finally(() => db.$disconnect());
