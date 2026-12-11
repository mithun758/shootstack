import "server-only";
import { db } from "./client";

export interface CalendarReservation {
  id: string; itemId: string; bookingId: string;
  start: Date; end: Date;            // reserved period, including buffer after return
  pickupAt: Date | null; returnAt: Date | null;
  code: string | null; status: string | null; creatorName: string | null;
}

/** Scoped by the house through the Item join, so one house can never read another's reservations. */
export function listHouseReservations(houseId: string, from: Date, to: Date) {
  return db.$queryRaw<CalendarReservation[]>`
    SELECT r.id, r."itemId", r."bookingId", lower(r.period) AS start, upper(r.period) AS "end",
           b."pickupAt", b."returnAt", b.code, b.status::text AS status, cp.name AS "creatorName"
    FROM "ItemReservation" r
    JOIN "Item" i ON i.id = r."itemId" AND i."houseId" = ${houseId}::uuid
    LEFT JOIN "Booking" b ON b.id = r."bookingId"
    LEFT JOIN "CreatorProfile" cp ON cp."userId" = b."creatorId"
    WHERE r.period && tstzrange(${from}::timestamptz, ${to}::timestamptz, '[)')
    ORDER BY i.name, lower(r.period)`;
}

export function listCalendarItems(houseId: string) {
  return db.item.findMany({
    where: { houseId, status: { not: "RETIRED" } },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: { id: true, name: true, serial: true, category: true, status: true },
  });
}
