"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, CircleAlert, Inbox, PackageCheck, PackageOpen, Wallet } from "lucide-react";
import { EmptyState, Skeleton } from "@/components/ui/data";
import { Drawer } from "@/components/ui/overlays";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
import { PageHeader } from "@/components/shell/house-shell";
import { formatInr } from "@/lib/domain/money";
import { IST, relativeWithClock } from "@/lib/domain/time";
import { cn } from "@/lib/utils";
import { peekBookingAction } from "@/app/(house)/today/actions";
import type { Board, BoardCard, Peek } from "@/lib/db/today";

const pill = (c: BoardCard, kind: "pickup" | "return" | "overdue") =>
  kind === "overdue" ? "OVERDUE" : c.status === "APPROVED" ? "AWAITING_PAYMENT" : c.status === "FUNDED" ? "FUNDED" : c.status === "PICKED_UP" ? "OUT" : c.status === "SETTLED" ? "SETTLED" : "INSPECTING";

export function TodayBoard({ board }: { board: Board }) {
  const router = useRouter();
  const params = useSearchParams();
  const [peekId, setPeekId] = React.useState<string | null>(params.get("peek"));
  const s = board.summary;
  const close = () => { setPeekId(null); if (params.get("peek")) router.replace("/today"); };

  const stats = [
    { icon: PackageOpen, label: "Pickups", value: `${s.pickupsLeft} left`, hint: `${s.pickupsTotal} today`, href: "#pickups" },
    { icon: PackageCheck, label: "Returns", value: `${s.returnsLeft} left`, hint: `${s.returnsTotal} due today`, href: "#returns" },
    { icon: CircleAlert, label: "Overdue", value: String(s.overdueCount), hint: s.lateFeesPaise > 0 ? `${formatInr(s.lateFeesPaise)} late fees` : "Nothing late", href: "#overdue", tone: s.overdueCount > 0 ? "alert" : undefined },
    { icon: Inbox, label: "Requests", value: String(s.requestsWaiting), hint: s.requestsWaiting === 1 ? "waiting for you" : "waiting for you", href: "/inbox" },
    { icon: Wallet, label: "Deposits held", paise: s.depositsHeldPaise, hint: "for renters, not income", href: "/deposits" },
  ] as const;

  return (
    <>
      <PageHeader title="Today" subtitle={board.dateLabel} />
      <ul className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Day summary">
        {stats.map((x) => {
          const Icon = x.icon;
          return (
            <li key={x.label}>
              <Link href={x.href} className="flex h-full flex-col gap-1 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-elevated">
                <span className="flex items-center gap-2 text-xs text-ink-2"><Icon size={16} strokeWidth={1.5} aria-hidden className={"tone" in x && x.tone === "alert" ? "text-coral" : undefined} />{x.label}</span>
                <span className={cn("font-heading text-2xl font-semibold", "tone" in x && x.tone === "alert" && "text-coral")}>{"paise" in x ? <Odometer paise={x.paise} /> : x.value}</span>
                <span className="text-xs text-ink-2">{x.hint}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="grid gap-8 xl:grid-cols-3">
        <Column id="pickups" title="Pickups" count={board.pickups.length} empty="No pickups today." cards={board.pickups} kind="pickup" onOpen={setPeekId} />
        <Column id="returns" title="Returns" count={board.returns.length} empty="No more returns due today." cards={board.returns} kind="return" onOpen={setPeekId} />
        <Column id="overdue" title="Overdue" count={board.overdue.length} empty="Nothing is overdue." cards={board.overdue} kind="overdue" onOpen={setPeekId} />
      </div>
      <PeekDrawer id={peekId} onClose={close} />
    </>
  );
}

function Column({ id, title, count, empty, cards, kind, onOpen }: { id: string; title: string; count: number; empty: string; cards: BoardCard[]; kind: "pickup" | "return" | "overdue"; onOpen: (id: string) => void }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-6">
      <h2 id={`${id}-h`} className="mb-3 flex items-center gap-2 font-heading text-lg font-semibold">{title}<span className={cn("tnum rounded-chip px-2 py-0.5 text-xs font-medium", kind === "overdue" && count > 0 ? "bg-[color-mix(in_srgb,var(--coral)_14%,transparent)] text-coral" : "bg-elevated text-ink-2")}>{count}</span></h2>
      {cards.length === 0 ? <EmptyState icon={<CalendarCheck size={28} strokeWidth={1.5} />} title={empty} body={kind === "pickup" ? "Confirmed pickups for today appear here." : kind === "return" ? "Gear due back later today appears here." : "Bookings past their return time appear here."} />
        : <ul className="space-y-3">{cards.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onOpen(c.id)} className={cn("flex w-full flex-col gap-2 rounded-card border bg-surface p-4 text-left transition-colors hover:bg-elevated", kind === "overdue" ? "border-coral" : "border-line hover:border-line-strong", c.done && "opacity-70")}>
              <span className="flex flex-wrap items-start justify-between gap-2">
                <span className="min-w-0"><span className="block truncate font-medium">{c.renter}</span><span className="block text-xs text-ink-2"><span className="font-mono">{c.code}</span> · {c.items} {c.items === 1 ? "item" : "items"}</span></span>
                <StatusPill status={pill(c, kind)} />
              </span>
              {c.at && <span className="text-sm text-ink-2">{kind === "pickup" ? "Pickup" : "Due"} {relativeWithClock(new Date(c.at))}</span>}
              <span className="tnum flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-2 text-xs text-ink-2">
                <span>Rental {formatInr(c.rentalPaise)}</span>
                <span>{c.depositState === "AWAITING" ? `Deposit ${formatInr(c.depositPaise)} awaiting` : c.depositState === "NONE" ? "No deposit" : `Deposit ${formatInr(c.depositPaise)} ${c.depositState === "HELD" ? "held" : "settled"}`}</span>
                {c.lateFeePaise > 0 && <span className="font-medium text-coral">Late fee {formatInr(c.lateFeePaise)}</span>}
              </span>
            </button>
          </li>
        ))}</ul>}
    </section>
  );
}

function PeekDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [d, setD] = React.useState<Peek | null | undefined>(undefined);
  React.useEffect(() => { setD(undefined); if (id) peekBookingAction(id).then(setD).catch(() => setD(null)); }, [id]);
  return (
    <Drawer open={!!id} onOpenChange={(o) => !o && onClose()} title={d ? d.code : "Booking"} description={d ? d.renter : undefined}>
      {d === undefined ? <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-32" /></div>
        : d === null ? <p className="text-ink-2">We could not find that booking.</p>
        : (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center gap-2"><StatusPill status={d.status === "APPROVED" ? "AWAITING_PAYMENT" : d.status === "FUNDED" ? "FUNDED" : d.status === "PICKED_UP" ? "OUT" : d.status === "SETTLED" ? "SETTLED" : "INSPECTING"} /></div>
            <dl className="grid grid-cols-2 gap-4">
              <div><dt className="text-xs text-ink-2">Pickup</dt><dd>{d.pickupAt ? IST.format(new Date(d.pickupAt)) : "Not set"}</dd></div>
              <div><dt className="text-xs text-ink-2">Return</dt><dd>{d.returnAt ? IST.format(new Date(d.returnAt)) : "Not set"}</dd></div>
              <div><dt className="text-xs text-ink-2">Rental</dt><dd className="tnum">{formatInr(d.rentalPaise)}</dd></div>
              <div><dt className="text-xs text-ink-2">Funding</dt><dd>{d.fundingMode === "AGENCY" ? "Agency pays rental" : "Creator pays"}</dd></div>
              <div><dt className="text-xs text-ink-2">Deposit</dt><dd className="tnum">{d.deposit ? <>{formatInr(d.deposit.heldPaise)} <StatusPill status={d.deposit.status} className="ml-1" /></> : d.depositExpectedPaise > 0 ? <>{formatInr(d.depositExpectedPaise)} <StatusPill status="AWAITING_PAYMENT" className="ml-1" /></> : "None"}</dd></div>
              {d.lateFeePaise > 0 && <div><dt className="text-xs text-ink-2">Late fee</dt><dd className="tnum text-coral">{formatInr(d.lateFeePaise)}</dd></div>}
            </dl>
            <ul className="divide-y divide-line rounded-card border border-line" aria-label="Items">{d.lines.map((l) => <li key={l.serial} className="flex items-center justify-between gap-3 p-3"><span className="min-w-0"><span className="block truncate font-medium">{l.name}</span><span className="block font-mono text-xs text-ink-2">{l.serial}</span></span><span className="tnum text-xs text-ink-2">Deposit {formatInr(l.depositPaise)}</span></li>)}</ul>
            {["RETURNED_PENDING_INSPECTION", "INSPECTED"].includes(d.status) && <Link href="/concerns" className="inline-flex min-h-11 items-center font-medium text-iris-text underline-offset-4 hover:underline">Open in Returns</Link>}
            {d.status === "PICKED_UP" && <p className="text-ink-2">Warehouse staff scan items back in from Scan Mode.</p>}
          </div>
        )}
    </Drawer>
  );
}
