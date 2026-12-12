import { notFound } from "next/navigation";
import { z } from "zod";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { getPassport } from "@/lib/db/passports";
import { resolveGear } from "@/lib/db/gear-images";
import { db } from "@/lib/db/client";
import { PassportView } from "@/components/passports/passport-view";

export const metadata = { title: "Gear Passport · ShootStack" };

export default async function PassportPage({ params }: { params: Promise<{ itemId: string }> }) {
  const user = await requireRole("HOUSE_ADMIN");
  const { itemId } = await params;
  if (!z.string().uuid().safeParse(itemId).success) notFound();
  const p = await getPassport(requireHouseId(user), itemId); // scoped to this house in the query
  if (!p) notFound();
  const g = await resolveGear([{ id: p.item.id, name: p.item.name, category: p.item.category, modelKey: (await db.item.findUnique({ where: { id: p.item.id }, select: { modelKey: true } }))?.modelKey ?? null }]);
  return <PassportView item={p.item} entries={p.entries} image={g[p.item.id]?.cover ?? null} />;
}
