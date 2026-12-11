"use client";
import { Wallet } from "lucide-react";
import { DataTable, EmptyState } from "@/components/ui/data";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
import { formatInr } from "@/lib/domain/money";
import { IST } from "@/lib/domain/time";
import type { LedgerRow } from "@/lib/db/deposits";

interface Totals { heldNowPaise: number; awaitingPaise: number; returnedPaise: number; keptPaise: number; rentalReceivedPaise: number }
const dash = <span className="text-ink-2" aria-label="none">–</span>;
const money = (p: number | undefined) => (p ? formatInr(p) : dash);

export function HouseLedger({ rows, totals }: { rows: LedgerRow[]; totals: Totals }) {
  const cards: [string, number, string][] = [
    ["Held for renters", totals.heldNowPaise, "Safe with you until the gear is checked"],
    ["Awaiting payment", totals.awaitingPaise, "Approved, deposit not paid yet"],
    ["Returned", totals.returnedPaise, "Refunded to renters"],
    ["Kept for damage", totals.keptPaise, "Agreed with evidence"],
  ];
  return (
    <div className="space-y-6">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Deposit totals">
        {cards.map(([label, paise, hint]) => (
          <li key={label} className="rounded-card border border-line bg-surface p-4">
            <p className="text-xs text-ink-2">{label}</p>
            <p className="mt-1 font-heading text-2xl font-semibold"><Odometer paise={paise} /></p>
            <p className="mt-1 text-xs text-ink-2">{hint}</p>
          </li>
        ))}
      </ul>
      <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-2">
        Deposits belong to the renter while you hold them, so they are never counted as your income. Rental received so far: <span className="tnum font-medium text-ink">{formatInr(totals.rentalReceivedPaise)}</span>.
      </p>
      <DataTable
        rows={rows}
        empty={<EmptyState icon={<Wallet size={32} strokeWidth={1.5} />} title="No deposits yet" body="Deposits show up here once a request is approved." />}
        columns={[
          { key: "b", header: "Booking", render: (r) => <span><span className="block font-medium">{r.counterparty}</span><span className="block font-mono text-xs text-ink-2">{r.code}</span></span> },
          { key: "d", header: "Dates", render: (r) => (r.pickupAt && r.returnAt ? `${IST.format(new Date(r.pickupAt)).split(",")[0]} to ${IST.format(new Date(r.returnAt)).split(",")[0]}` : dash) },
          { key: "h", header: "Deposit", align: "right", render: (r) => formatInr(r.deposit?.heldPaise ?? r.expectedPaise) },
          { key: "x", header: "Deducted", align: "right", render: (r) => money(r.deposit?.deductedPaise) },
          { key: "r", header: "Returned", align: "right", render: (r) => money(r.deposit?.refundedPaise) },
          { key: "s", header: "Status", render: (r) => (r.deposit ? <StatusPill status={r.deposit.status} /> : r.expectedPaise > 0 ? <StatusPill status="AWAITING_PAYMENT" /> : <span className="text-ink-2">No deposit</span>) },
        ]}
      />
    </div>
  );
}
