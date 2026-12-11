import Link from "next/link";
import { requireRole } from "@/lib/auth/guards";
import { listCreatorShoots } from "@/lib/db/bookings";
import { bookingEligibility } from "@/lib/domain/eligibility";
import { EmptyState } from "@/components/ui/data";
import { StatusLabel } from "@/components/ui/status-pill";
import { PillLink } from "@/components/ui/button";
import { Screen } from "@/components/shell/screen";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { IST } from "@/lib/domain/time";
import { shootStatus } from "@/lib/domain/shoot-status";

export const metadata = { title: "Your shoots · ShootStack" };

export default async function Shoots() {
  const user = await requireRole("CREATOR");
  const shoots = await listCreatorShoots(user.id);
  const eligible = bookingEligibility(user.creator?.kycStatus);
  return (
    <Screen eyebrow="Renter" code={`${shoots.length} ${shoots.length === 1 ? "SHOOT" : "SHOOTS"}`} title="Your shoots" titleLines={["Your", "shoots."]} lede="Gear for your next shoot, funded through your brand deal."
      actions={<PillLink variant="primary" size="lg" href="/brief">Start a shoot</PillLink>}>
      {!eligible.ok && <p className="mono mb-8 text-fg-muted">{eligible.message} You can still build a kit and see the price.</p>}
      {shoots.length === 0 ? (
        <EmptyState title="No shoots yet." body="Start a shoot to build a kit and pick your dates." />
      ) : (
        <ul className="border-t border-line">
          {shoots.map((s) => {
            const booking = s.bookings.find((b) => b.status !== "CANCELLED") ?? s.bookings[0];
            return (
              <li key={s.id}>
                <Link href={`/shoots/${s.id}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 border-b border-line py-5 transition-colors duration-[var(--t-fast)] hover:text-accent">
                  <span className="min-w-0">
                    <span className="display block text-3xl md:text-4xl">{SHOOT_TYPE_LABEL[s.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? s.shootType} shoot</span>
                    <span className="mono tnum mt-1 block text-fg-muted">
                      {booking?.code}{booking?.code ? " · " : ""}
                      {booking?.pickupAt && booking.returnAt ? `${IST.format(booking.pickupAt).split(",")[0]} to ${IST.format(booking.returnAt).split(",")[0]}` : `Started ${IST.format(s.createdAt).split(",")[0]}`}
                      {booking ? ` · ${booking._count.items} ${booking._count.items === 1 ? "item" : "items"}` : ""}
                    </span>
                  </span>
                  <StatusLabel status={shootStatus(booking)} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Screen>
  );
}
