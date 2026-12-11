import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { listCalendarItems, listHouseReservations } from "@/lib/db/calendar";
import { CalendarClient } from "@/components/calendar/calendar-client";
import { addDays, IST, isDateKey, istDayStart } from "@/lib/domain/time";

export const metadata = { title: "Calendar · ShootStack" };
const DAYS = 28;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const user = await requireRole("HOUSE_ADMIN");
  const houseId = requireHouseId(user);
  const { from: q } = await searchParams;
  const todayKey = IST.dateKey(new Date());
  const fromKey = isDateKey(q) ? q : todayKey;
  const from = istDayStart(fromKey);
  const to = addDays(from, DAYS);

  const [house, items, reservations] = await Promise.all([
    db.rentalHouse.findUniqueOrThrow({ where: { id: houseId }, select: { bufferHours: true } }),
    listCalendarItems(houseId),
    listHouseReservations(houseId, from, to),
  ]);

  return (
    <CalendarClient
      fromKey={fromKey} todayKey={todayKey} days={DAYS} bufferHours={house.bufferHours} items={items}
      reservations={reservations.map((r) => ({
        id: r.id, itemId: r.itemId, bookingId: r.bookingId, code: r.code, status: r.status, creatorName: r.creatorName,
        start: r.start.toISOString(), end: r.end.toISOString(),
        pickupAt: (r.pickupAt ?? r.start).toISOString(), returnAt: (r.returnAt ?? new Date(r.end.getTime() - house.bufferHours * 3_600_000)).toISOString(),
      }))}
    />
  );
}
