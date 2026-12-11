import "server-only";
import { db } from "./client";

const POST_APPROVAL = ["APPROVED", "FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"] as const;
const approvedDeposit = (items: { lineStatus: string; depositPaise: number }[]) => items.filter((l) => l.lineStatus === "APPROVED").reduce((s, l) => s + l.depositPaise, 0);

export interface LedgerRow {
  id: string; code: string; counterparty: string; pickupAt: string | null; returnAt: string | null; bookingStatus: string;
  expectedPaise: number;
  deposit: { heldPaise: number; deductedPaise: number; refundedPaise: number; status: string } | null;
}

function toRow(b: Awaited<ReturnType<typeof loadBookings>>[number], counterparty: string): LedgerRow {
  return {
    id: b.id, code: b.code, counterparty, pickupAt: b.pickupAt?.toISOString() ?? null, returnAt: b.returnAt?.toISOString() ?? null, bookingStatus: b.status,
    expectedPaise: approvedDeposit(b.items),
    deposit: b.deposit ? { heldPaise: b.deposit.heldPaise, deductedPaise: b.deposit.deductedPaise, refundedPaise: b.deposit.refundedPaise, status: b.deposit.status } : null,
  };
}

const loadBookings = (where: { houseId?: string; creatorId?: string }) =>
  db.booking.findMany({
    relationLoadStrategy: "join", where: { ...where, status: { in: [...POST_APPROVAL] } }, orderBy: { createdAt: "desc" },
    include: { creator: { select: { name: true } }, house: { select: { name: true } }, items: { select: { lineStatus: true, depositPaise: true } }, deposit: true, payments: { select: { kind: true, status: true, amountPaise: true } } },
  });

/** House ledger. Deposits are the renters' money in trust, so they are totalled apart from rental income. */
export async function houseLedger(houseId: string) {
  const bookings = await loadBookings({ houseId });
  const rows = bookings.map((b) => toRow(b, b.creator.name));
  const sum = (f: (r: LedgerRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  return {
    rows,
    totals: {
      heldNowPaise: sum((r) => (r.deposit?.status === "HELD" ? r.deposit.heldPaise : 0)),
      awaitingPaise: sum((r) => (r.deposit ? 0 : r.bookingStatus === "APPROVED" ? r.expectedPaise : 0)),
      returnedPaise: sum((r) => r.deposit?.refundedPaise ?? 0),
      keptPaise: sum((r) => r.deposit?.deductedPaise ?? 0),
      rentalReceivedPaise: bookings.reduce((s, b) => s + b.payments.filter((p) => p.kind === "RENTAL" && p.status === "PAID").reduce((a, p) => a + p.amountPaise, 0), 0),
    },
  };
}

/** The creator's own deposits, wallet style. Scoped by creator in the query. */
export async function creatorDeposits(creatorId: string) {
  const bookings = await loadBookings({ creatorId });
  const rows = bookings.map((b) => ({ ...toRow(b, b.house.name), shootId: b.briefId }));
  return {
    rows,
    heldNowPaise: rows.reduce((s, r) => s + (r.deposit?.status === "HELD" ? r.deposit.heldPaise : 0), 0),
  };
}
