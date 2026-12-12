import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { scanHome } from "@/lib/db/handovers";
import { ScanApp } from "@/components/scan/scan-app";

export const metadata = { title: "Scan mode · ShootStack" };

export default async function Scan({ searchParams }: { searchParams: Promise<{ booking?: string; phase?: string }> }) {
  const sp = await searchParams;
  const user = await requireRole("WAREHOUSE");
  const [home, house] = await Promise.all([scanHome(user), db.rentalHouse.findUniqueOrThrow({ where: { id: requireHouseId(user) }, select: { name: true } })]);
  const start = sp.booking && /^[0-9a-f-]{36}$/.test(sp.booking) ? { bookingId: sp.booking, phase: sp.phase === "RETURN" ? ("RETURN" as const) : ("PICKUP" as const) } : null;
  return <ScanApp houseName={house.name} pickups={home.pickups} out={home.out} start={start} />;
}
