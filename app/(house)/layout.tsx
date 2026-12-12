import { Suspense } from "react";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { signOut } from "@/lib/actions/auth";
import { LiveBaseline } from "@/components/shell/live-baseline";
import { HouseShell } from "@/components/shell/house-shell";

/** The house name is looked up on the side, so the shell and the page title do not wait for it. */
async function HouseName({ id }: { id: string }) {
  const house = await db.rentalHouse.findUnique({ where: { id }, select: { name: true } });
  return <>{house?.name ?? "Your house"}</>;
}

export default async function HouseLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("HOUSE_ADMIN");
  return (
    <HouseShell
      live={<LiveBaseline />}
      houseName={<Suspense fallback={<span className="inline-block h-3 w-24 rounded bg-elevated align-middle" aria-hidden />}><HouseName id={requireHouseId(user)} /></Suspense>}
      signOut={<form action={signOut}><button className="min-h-11 w-full rounded-control px-3 text-left text-sm text-ink-2 hover:bg-elevated hover:text-ink">Sign out</button></form>}
    >
      {children}
    </HouseShell>
  );
}
