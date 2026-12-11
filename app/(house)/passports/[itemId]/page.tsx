import { notFound } from "next/navigation";
import { z } from "zod";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { getPassport } from "@/lib/db/passports";
import { PassportView } from "@/components/passports/passport-view";

export const metadata = { title: "Gear Passport · ShootStack" };

export default async function PassportPage({ params }: { params: Promise<{ itemId: string }> }) {
  const user = await requireRole("HOUSE_ADMIN");
  const { itemId } = await params;
  if (!z.string().uuid().safeParse(itemId).success) notFound();
  const p = await getPassport(requireHouseId(user), itemId); // scoped to this house in the query
  if (!p) notFound();
  return <PassportView item={p.item} entries={p.entries} />;
}
