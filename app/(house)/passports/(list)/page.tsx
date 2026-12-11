import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { listPassports } from "@/lib/db/passports";
import { PassportList } from "@/components/passports/passport-list";

export const metadata = { title: "Passports · ShootStack" };

export default async function PassportsPage() {
  const user = await requireRole("HOUSE_ADMIN");
  return <PassportList items={await listPassports(requireHouseId(user))} />;
}
