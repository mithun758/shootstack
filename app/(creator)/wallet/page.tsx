import Link from "next/link";
import { requireRole } from "@/lib/auth/guards";
import { creatorDeposits } from "@/lib/db/deposits";
import { EmptyState } from "@/components/ui/data";
import { Figure } from "@/components/ui/figure";
import { SplitBar } from "@/components/ui/split-bar";
import { StatusLabel } from "@/components/ui/status-pill";
import { Screen } from "@/components/shell/screen";
import { IST } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";

export const metadata = { title: "Deposits · ShootStack" };

export default async function CreatorDeposits() {
  const user = await requireRole("CREATOR");
  const { rows, heldNowPaise } = await creatorDeposits(user.id);
  const open = rows.filter((r) => !r.deposit || r.deposit.status === "HELD");
  const done = rows.filter((r) => r.deposit && r.deposit.status !== "HELD");

  const row = (r: (typeof rows)[number]) => {
    const d = r.deposit;
    const total = d?.heldPaise ?? r.expectedPaise;
    const settled = !!d && d.status !== "HELD";
    return (
      <li key={r.id}>
        <Link href={r.shootId ? `/shoots/${r.shootId}` : "/shoots"} className="group grid gap-x-8 gap-y-3 border-b border-line py-5 transition-colors duration-[var(--t-fast)] hover:text-accent md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center">
          <span className="min-w-0"><span className="display block truncate text-2xl">{r.counterparty}</span><span className="mono tnum mt-1 block text-fg-muted">{r.code}{r.pickupAt ? ` · ${IST.format(new Date(r.pickupAt)).split(",")[0]}` : ""}</span></span>
          <span className="min-w-0">{d ? (settled ? <SplitBar releasedPaise={d.refundedPaise} deductedPaise={d.deductedPaise} /> : <SplitBar releasedPaise={0} deductedPaise={d.deductedPaise} heldPaise={d.heldPaise - d.deductedPaise} />) : <span className="mono text-fg-muted">Not paid yet</span>}</span>
          <span className="flex items-center justify-between gap-6 md:flex-col md:items-end md:gap-1"><span className="display tnum text-2xl">{formatInr(total)}</span><StatusLabel status={d ? d.status : "AWAITING_PAYMENT"} /></span>
        </Link>
      </li>
    );
  };

  return (
    <Screen eyebrow="Renter" code="DEPOSITS" title="Deposits" titleLines={["Deposits."]} lede="Held safely while you shoot, returned after the gear is checked.">
      <div className="mb-14"><Figure paise={heldNowPaise} unit="INR · HELD FOR YOU RIGHT NOW" /></div>
      {rows.length === 0 ? <EmptyState title="No deposits yet." body="When an order is approved, its deposit shows up here." /> : (
        <div className="space-y-12">
          {open.length > 0 && <section aria-labelledby="open-h"><h2 id="open-h" className="mono mb-3 font-normal text-fg-muted">Open</h2><ul className="border-t border-line">{open.map(row)}</ul></section>}
          {done.length > 0 && <section aria-labelledby="done-h"><h2 id="done-h" className="mono mb-3 font-normal text-fg-muted">Settled</h2><ul className="border-t border-line">{done.map(row)}</ul></section>}
        </div>
      )}
    </Screen>
  );
}
