import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { getCreatorShoot, listAddableItems, unavailableDays } from "@/lib/db/bookings";
import { getFundingState } from "@/lib/db/payments";
import { getConcernForCreator } from "@/lib/db/inspections";
import { trackerEvents } from "@/lib/db/tracker";
import { itemInfo, lineHandling } from "@/lib/db/gear-info";
import { lineRentalPaise, rentalDays } from "@/lib/domain/pricing";
import { appOrigin } from "@/lib/services/origin";
import { bookingEligibility } from "@/lib/domain/eligibility";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { addDays } from "@/lib/domain/time";
import { z } from "zod";
import { resolveGear } from "@/lib/db/gear-images";
import { warehouseView } from "@/lib/db/warehouse-view";
import { lineAvailability, requirementsView } from "@/lib/db/requirements-view";
import { ShootFlow, type FlowAddable, type FlowBooking } from "@/components/creator/shoot-flow";

export const metadata = { title: "Shoot · ShootStack" };

export default async function ShootPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ reading?: string }> }) {
  const user = await requireRole("CREATOR");
  const { id } = await params;
  const { reading } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const shoot = await getCreatorShoot(user.id, id); // scoped to this creator in the query
  if (!shoot) notFound();
  const { brief, booking } = shoot;

  let flowBooking: FlowBooking | null = null;
  let addable: FlowAddable[] = [];
  let unavailable: string[] = [];
  const imgs = booking ? await resolveGear(booking.items.map((l) => ({ id: l.itemId, name: l.item.name, category: l.item.category, modelKey: l.item.modelKey }))) : {};
  const avail = booking ? await lineAvailability({ houseId: booking.houseId, bufferHours: booking.house.bufferHours, pickupAt: booking.pickupAt, returnAt: booking.returnAt, lines: booking.items.map((l) => ({ itemId: l.itemId, category: l.item.category })) }) : {};
  if (booking) {
    const dep = (i: (typeof booking.items)[number]["item"]) => itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise);
    flowBooking = {
      id: booking.id, code: booking.code, status: booking.status, houseName: booking.house.name, pickupLocation: booking.house.pickupLocation,
      pickupAt: booking.pickupAt?.toISOString() ?? null, returnAt: booking.returnAt?.toISOString() ?? null,
      fundingMode: booking.fundingMode, quotePaise: booking.quotePaise, rejectionReason: booking.rejectionReason,
      lines: booking.items.map((l) => ({ must: l.must, suggested: l.suggested, clash: avail[l.itemId] ?? null, id: l.id, itemId: l.itemId, name: l.item.name, category: l.item.category, serial: l.item.serial, dayRatePaise: l.dayRatePaise, depositPaise: l.depositPaise, lineStatus: l.lineStatus, image: imgs[l.itemId]?.cover ?? null, components: l.item.components, itemStatus: l.item.status })),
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
    flowBooking.warehouse = await warehouseView(user, booking);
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
      const addImgs = await resolveGear(items.map((i) => ({ id: i.id, name: i.name, category: i.category, modelKey: i.modelKey })));
      addable = items.map((i) => ({ id: i.id, name: i.name, category: i.category, serial: i.serial, dayRatePaise: i.dayRateInrPaise, depositPaise: dep(i), image: addImgs[i.id]?.cover ?? null, components: i.components }));
      const now = new Date();
      unavailable = await unavailableDays([...booking.items.map((l) => l.itemId)], now, addDays(now, 120));
    }
  }
  const knowledge = flowBooking ? await itemInfo([...flowBooking.lines.map((l) => l.itemId), ...addable.map((a) => a.id)]) : {};
  const handling = flowBooking && booking && booking.status !== "DRAFT" ? await lineHandling(booking.id, booking.status) : {};
  if (flowBooking) flowBooking.lines = flowBooking.lines.map((l) => ({ ...l, handling: handling[l.id] ?? null }));
  return (
    <ShootFlow
      info={knowledge} requirements={await requirementsView(brief, booking?.status === "DRAFT")}
      brief={{ id: brief.id, shootType: brief.shootType, notes: brief.notes, hasFile: !!brief.filePath }}
      booking={flowBooking} addable={addable} unavailableDays={unavailable}
      canBook={bookingEligibility(user.creator?.kycStatus).ok} showReading={reading === "1"}
      kyc={{ status: user.creator?.kycStatus ?? "PENDING", submittedAt: user.createdAt.toISOString(), reason: user.creator?.kycRejectionReason ?? null }}
    />
  );
}
