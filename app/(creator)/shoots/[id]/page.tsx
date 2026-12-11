import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { getCreatorShoot, listAddableItems, unavailableDays } from "@/lib/db/bookings";
import { getFundingState } from "@/lib/db/payments";
import { getConcernForCreator } from "@/lib/db/inspections";
import { trackerEvents } from "@/lib/db/tracker";
import { lineRentalPaise, rentalDays } from "@/lib/domain/pricing";
import { appOrigin } from "@/lib/services/origin";
import { bookingEligibility } from "@/lib/domain/eligibility";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { addDays } from "@/lib/domain/time";
import { z } from "zod";
import { ShootFlow, type FlowAddable, type FlowBooking } from "@/components/creator/shoot-flow";

export const metadata = { title: "Shoot · ShootStack" };

export default async function ShootPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("CREATOR");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const shoot = await getCreatorShoot(user.id, id); // scoped to this creator in the query
  if (!shoot) notFound();
  const { brief, booking } = shoot;

  let flowBooking: FlowBooking | null = null;
  let addable: FlowAddable[] = [];
  let unavailable: string[] = [];
  if (booking) {
    const dep = (i: (typeof booking.items)[number]["item"]) => itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise);
    flowBooking = {
      id: booking.id, code: booking.code, status: booking.status, houseName: booking.house.name, pickupLocation: booking.house.pickupLocation,
      pickupAt: booking.pickupAt?.toISOString() ?? null, returnAt: booking.returnAt?.toISOString() ?? null,
      fundingMode: booking.fundingMode, quotePaise: booking.quotePaise, rejectionReason: booking.rejectionReason,
      lines: booking.items.map((l) => ({ id: l.id, itemId: l.itemId, name: l.item.name, category: l.item.category, serial: l.item.serial, dayRatePaise: l.dayRatePaise, depositPaise: l.depositPaise, lineStatus: l.lineStatus })),
    };
    if (["APPROVED", "FUNDED"].includes(booking.status)) {
      const f = await getFundingState(user.id, booking.id);
      if (f) {
        const dep = f.booking.deposit;
        flowBooking.funding = {
          rows: f.required.map((r) => ({ kind: r.kind, payer: r.payer, amountPaise: r.amountPaise, paid: f.funding.paid.some((p) => p.kind === r.kind) })),
          fullyFunded: f.funding.fullyFunded,
          agencyUrl: f.hasAgencyLink ? `${await appOrigin()}/pay/${f.payToken}` : null,
          deposit: dep ? { heldPaise: dep.heldPaise, deductedPaise: dep.deductedPaise, status: dep.status } : null,
        };
      }
    }
    if (["PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"].includes(booking.status)) {
      const dep = booking.deposit;
      const concern = await getConcernForCreator(user.id, booking.id);
      flowBooking.rental = {
        status: booking.status, houseName: booking.house.name, returnAt: booking.returnAt?.toISOString() ?? null, overdue: booking.overdue, lateFeePaise: booking.lateFeePaise,
        deposit: dep ? { heldPaise: dep.heldPaise, deductedPaise: dep.deductedPaise, refundedPaise: dep.refundedPaise, status: dep.status } : null,
        concern: concern ? { status: concern.status, lines: concern.lines, response: concern.response, finalLines: concern.finalLines } : null,
      };
    }
    if (booking.status !== "DRAFT") {
      const days = booking.pickupAt && booking.returnAt ? rentalDays(booking.pickupAt, booking.returnAt) : 1;
      const approved = booking.items.filter((l) => l.lineStatus !== "REJECTED");
      flowBooking.tracker = {
        events: await trackerEvents(user.id, booking.id),
        rentalPaise: booking.quotePaise ?? approved.reduce((sum, l) => sum + lineRentalPaise(l.dayRatePaise, days), 0),
        deposit: booking.deposit ? { heldPaise: booking.deposit.heldPaise - booking.deposit.deductedPaise, status: booking.deposit.status } : { expectedPaise: approved.reduce((sum, l) => sum + l.depositPaise, 0) },
      };
    }
    if (booking.status === "DRAFT") {
      const items = await listAddableItems(booking.houseId, booking.items.map((l) => l.itemId));
      addable = items.map((i) => ({ id: i.id, name: i.name, category: i.category, dayRatePaise: i.dayRateInrPaise, depositPaise: dep(i) }));
      const now = new Date();
      unavailable = await unavailableDays([...booking.items.map((l) => l.itemId)], now, addDays(now, 120));
    }
  }
  return (
    <ShootFlow
      brief={{ id: brief.id, shootType: brief.shootType, notes: brief.notes, hasFile: !!brief.filePath }}
      booking={flowBooking} addable={addable} unavailableDays={unavailable}
      canBook={bookingEligibility(user.creator?.kycStatus).ok}
    />
  );
}
