import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { signOut } from "@/lib/actions/auth";
import { HouseShell } from "@/components/shell/house-shell";

export default async function HouseLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("HOUSE_ADMIN");
  const house = await db.rentalHouse.findUnique({ where: { id: requireHouseId(user) }, select: { name: true } });
  return (
    <HouseShell
      houseName={house?.name ?? "Your house"}
      signOut={<form action={signOut}><button className="min-h-11 w-full rounded-control px-3 text-left text-sm text-ink-2 hover:bg-elevated hover:text-ink">Sign out</button></form>}
    >
      {children}
    </HouseShell>
  );
}
