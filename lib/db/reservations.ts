import "server-only";
import { Prisma } from "@prisma/client";
import { reservationPeriod, type Period } from "@/lib/domain/availability";

export const OVERLAP_MESSAGE = "This item was just booked for overlapping dates";

export class OverlapError extends Error {
  constructor(public itemId?: string) {
    super(OVERLAP_MESSAGE);
    this.name = "OverlapError";
  }
}

function isExclusionViolation(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    const meta = e.meta as { code?: string; message?: string } | undefined;
    return meta?.code === "23P01" || /23P01|exclusion constraint|item_reservation_no_overlap/i.test(`${meta?.message ?? ""} ${e.message}`);
  }
  return /23P01|item_reservation_no_overlap/i.test(String(e));
}

/**
 * The only way application code creates reservations. Run it inside the approval transaction.
 * Postgres' exclusion constraint is the final guard; this turns its error into a plain message.
 * All items succeed or none do (the caller's transaction rolls back).
 */
export async function reserveItems(
  tx: Prisma.TransactionClient,
  args: { bookingId: string; itemIds: string[]; pickupAt: Date; returnAt: Date; bufferHours: number },
): Promise<void> {
  const period = reservationPeriod(args.pickupAt, args.returnAt, args.bufferHours);
  for (const itemId of args.itemIds) {
    try {
      await tx.$executeRaw`
        INSERT INTO "ItemReservation" (id, "itemId", "bookingId", period)
        VALUES (gen_random_uuid(), ${itemId}::uuid, ${args.bookingId}::uuid,
                tstzrange(${period.start}::timestamptz, ${period.end}::timestamptz, '[)'))`;
    } catch (e) {
      if (isExclusionViolation(e)) throw new OverlapError(itemId);
      throw e;
    }
  }
}

export async function releaseReservations(tx: Prisma.TransactionClient, bookingId: string): Promise<void> {
  await tx.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ${bookingId}::uuid`;
}

export interface ReservationRow { id: string; itemId: string; bookingId: string; start: Date; end: Date }

/** Reservations that touch [from, to) for the given items. */
export async function listReservations(
  db: Prisma.TransactionClient,
  args: { itemIds: string[]; from: Date; to: Date },
): Promise<ReservationRow[]> {
  if (args.itemIds.length === 0) return [];
  return db.$queryRaw<ReservationRow[]>`
    SELECT id, "itemId", "bookingId", lower(period) AS start, upper(period) AS "end"
    FROM "ItemReservation"
    WHERE "itemId" = ANY(${args.itemIds}::uuid[])
      AND period && tstzrange(${args.from}::timestamptz, ${args.to}::timestamptz, '[)')
    ORDER BY lower(period)`;
}

export const toPeriod = (r: Pick<ReservationRow, "start" | "end">): Period => ({ start: r.start, end: r.end });
