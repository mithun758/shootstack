import Link from "next/link";
import { Wallet } from "lucide-react";
import { requireRole } from "@/lib/auth/guards";
import { creatorDeposits } from "@/lib/db/deposits";
import { DepositRing } from "@/components/ui/booking";
import { EmptyState } from "@/components/ui/data";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
import { IST } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";

export const metadata = { title: "Deposits · ShootStack" };

export default async function CreatorDeposits() {
  const user = await requireRole("CREATOR");
  const { rows, heldNowPaise } = await creatorDeposits(user.id);
  const open = rows.filter((r) => !r.deposit || r.deposit.status === "HELD");
  const done = rows.filter((r) => r.deposit && r.deposit.status !== "HELD");

  const card = (r: (typeof rows)[number]) => {
    const d = r.deposit;
    const total = d?.heldPaise ?? r.expectedPaise;
    const settled = !!d && d.status !== "HELD";
    return (
      <li key={r.id}>
        <Link href={r.shootId ? `/shoots/${r.shootId}` : "/shoots"} className="flex items-center gap-4 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-elevated">
          {d
            ? <DepositRing size={96} tone={settled ? "mint" : "amber"} heldPaise={settled ? d.refundedPaise : d.heldPaise} deductedPaise={settled ? d.deductedPaise : 0} totalPaise={total} caption={settled ? "returned" : "held"} />
            : <div className="flex size-[96px] shrink-0 items-center justify-center rounded-full border-4 border-dashed border-line-strong text-center text-xs text-ink-2">Not paid</div>}
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-base font-semibold">{r.counterparty}</p>
            <p className="text-xs text-ink-2"><span className="font-mono">{r.code}</span>{r.pickupAt ? ` · ${IST.format(new Date(r.pickupAt)).split(",")[0]}` : ""}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2"><StatusPill status={d ? d.status : "AWAITING_PAYMENT"} />{d && d.deductedPaise > 0 && <span className="tnum text-xs text-ink-2">{formatInr(d.deductedPaise)} deducted</span>}</div>
          </div>
          <p className="tnum hidden text-right text-sm sm:block"><span className="block font-semibold">{formatInr(total)}</span><span className="text-xs text-ink-2">deposit</span></p>
        </Link>
      </li>
    );
  };

  return (
    <>
      <div className="mb-6"><h1 className="text-2xl md:text-3xl">Deposits</h1><p className="mt-1 text-ink-2">Held safely while you shoot, returned after the gear is checked.</p></div>
      <div className="mb-8 rounded-card border border-line bg-surface p-5">
        <p className="text-xs text-ink-2">Held for you right now</p>
        <p className="mt-1 font-heading text-3xl font-semibold"><Odometer paise={heldNowPaise} /></p>
      </div>
      {rows.length === 0 ? <EmptyState icon={<Wallet size={32} strokeWidth={1.5} />} title="No deposits yet" body="When a booking is approved, its deposit shows up here." /> : (
        <div className="space-y-8">
          {open.length > 0 && <section aria-labelledby="open-h"><h2 id="open-h" className="mb-3 font-heading text-lg font-semibold">Open</h2><ul className="grid gap-3">{open.map(card)}</ul></section>}
          {done.length > 0 && <section aria-labelledby="done-h"><h2 id="done-h" className="mb-3 font-heading text-lg font-semibold">Settled</h2><ul className="grid gap-3">{done.map(card)}</ul></section>}
        </div>
      )}
    </>
  );
}
