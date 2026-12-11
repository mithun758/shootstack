import Link from "next/link";
import { Clapperboard, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth/guards";
import { listCreatorShoots } from "@/lib/db/bookings";
import { bookingEligibility } from "@/lib/domain/eligibility";
import { EmptyState } from "@/components/ui/data";
import { StatusPill } from "@/components/ui/status-pill";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { IST } from "@/lib/domain/time";
import { shootStatus } from "@/lib/domain/shoot-status";

export const metadata = { title: "Your shoots · ShootStack" };

export default async function Shoots() {
  const user = await requireRole("CREATOR");
  const shoots = await listCreatorShoots(user.id);
  const eligible = bookingEligibility(user.creator?.kycStatus);
  const newShoot = eligible.ok
    ? <Link href="/new-shoot" className="inline-flex min-h-11 items-center gap-2 rounded-control bg-iris px-4 text-sm font-semibold text-iris-on transition-colors hover:bg-iris-hover"><Plus size={18} strokeWidth={1.5} aria-hidden />New shoot</Link>
    : <span className="inline-flex min-h-11 cursor-not-allowed items-center gap-2 rounded-control bg-iris px-4 text-sm font-semibold text-iris-on opacity-45" aria-disabled="true"><Plus size={18} strokeWidth={1.5} aria-hidden />New shoot</span>;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-2xl md:text-3xl">Your shoots</h1><p className="mt-1 text-ink-2">Gear for your next shoot, funded through your brand deal.</p></div>
        {newShoot}
      </div>
      {!eligible.ok && <p className="mb-6 text-sm text-ink-2">{eligible.message}</p>}
      {shoots.length === 0 ? (
        <EmptyState icon={<Clapperboard size={32} strokeWidth={1.5} />} title="No shoots yet" body={eligible.ok ? "Start a shoot to build a kit and pick your dates." : "Once your account is verified, you can start your first shoot here."} />
      ) : (
        <ul className="grid gap-3">
          {shoots.map((s) => {
            const booking = s.bookings.find((b) => b.status !== "CANCELLED") ?? s.bookings[0];
            return (
              <li key={s.id}>
                <Link href={`/shoots/${s.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-elevated">
                  <span>
                    <span className="block font-heading text-base font-semibold">{SHOOT_TYPE_LABEL[s.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? s.shootType} shoot</span>
                    <span className="block text-xs text-ink-2">
                      {booking?.code && <span className="font-mono">{booking.code}</span>}{booking?.code ? " · " : ""}
                      {booking?.pickupAt && booking.returnAt ? `${IST.format(booking.pickupAt).split(",")[0]} to ${IST.format(booking.returnAt).split(",")[0]}` : `Started ${IST.format(s.createdAt).split(",")[0]}`}
                      {booking ? ` · ${booking._count.items} ${booking._count.items === 1 ? "item" : "items"}` : ""}
                    </span>
                  </span>
                  <StatusPill status={shootStatus(booking)} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
