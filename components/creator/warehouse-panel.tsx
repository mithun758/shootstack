"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GearImage } from "@/components/ui/gear-image";
import { RollingNumber } from "@/components/ui/odometer";
import { answerSubstitutionAction, confirmPickupSlotAction } from "@/app/(creator)/shoots/[id]/actions";
import type { WarehouseView } from "@/lib/db/warehouse-view";
import { formatInr } from "@/lib/domain/money";
import { IST } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

const hm = (iso: string) => IST.format(new Date(iso)).replace(/^\d+ \w+ \d+, /, "").toUpperCase();
const signed = (p: number) => `${p >= 0 ? "+" : "−"}${formatInr(Math.abs(p))}`;

/**
 * The warehouse's work on this order, as the customer sees it: items ticking as they are packed, a change to answer,
 * the READY prompt with its pickup slots and then the pickup code, and counters while the counter hands over and takes back.
 */
export function WarehousePanel({ bookingId, w }: { bookingId: string; w: WarehouseView }) {
  return (
    <div className="space-y-10" data-warehouse-panel>
      {w.substitutions.map((s) => <SubstitutionCard key={s.id} s={s} />)}
      {w.packing && <Packing p={w.packing} />}
      {w.ready && <Ready bookingId={bookingId} r={w.ready} />}
      {w.handover && <Counter label="Handed over" n={w.handover.done} total={w.handover.total} id="handover" />}
      {w.returned && <Counter label="Returned" n={w.returned.done} total={w.returned.total} id="returned" />}
    </div>
  );
}

function Counter({ label, n, total, id }: { label: string; n: number; total: number; id: string }) {
  return <section aria-label={label} data-counter={id} className="border-t border-line pt-4"><p className="mono flex items-baseline gap-2 text-ink">{label.toUpperCase()} · <RollingNumber value={n} className="text-[15px]" /> / {total}</p></section>;
}

function Packing({ p }: { p: NonNullable<WarehouseView["packing"]> }) {
  return (
    <section aria-label="Packing" data-packing className="border-t border-accent pt-4">
      <p className="mono flex items-baseline gap-2 text-accent" aria-live="polite">PACKING · <RollingNumber value={p.done} className="text-[17px]" /> / {p.total}</p>
      <ul className="mt-4 flex gap-4 overflow-x-auto pb-2">
        {p.items.map((i) => (
          <li key={i.lineId} data-packed={i.picked || undefined} className="w-[96px] shrink-0">
            <span className="relative block"><GearImage item={i} image={i.image} width={96} className={cn("transition-opacity duration-[var(--t-slow)]", !i.picked && "opacity-40")} />
              {i.picked && <span aria-hidden className="absolute right-1 top-1 flex size-5 items-center justify-center bg-ink text-[12px] text-[var(--bg)]">✓</span>}</span>
            <p className="mono mt-1 truncate text-fg-muted">{i.picked ? "PACKED" : "TO PACK"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Ready({ bookingId, r }: { bookingId: string; r: NonNullable<WarehouseView["ready"]> }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  async function choose(iso: string) {
    setBusy(iso);
    const res = await confirmPickupSlotAction(bookingId, iso).catch(() => ({ ok: false as const, message: "We could not save that slot. Try again." }));
    setBusy(null);
    if (!res.ok) { toast.error(res.message); router.refresh(); return; }
    toast.success("Slot confirmed"); router.refresh();
  }
  return (
    <section aria-label="Your kit is ready" data-ready className="border-y border-ink py-6">
      <p className="mono flex items-center gap-3 text-accent"><span aria-hidden className="pulse-once inline-block size-[9px] rounded-pill bg-accent" />READY</p>
      <h2 className="display mt-2 text-[clamp(32px,6vw,64px)] leading-[0.95]">Your kit is packed and ready.</h2>
      <p className="mt-3 max-w-[60ch] text-[16px] text-ink-2">{r.items.join(", ")}. Collect from {r.location}.</p>
      {!r.slot && r.offer && (
        <div className="mt-6" data-slot-picker>
          <h3 className="mono mb-3 text-fg-muted">COMPLETE YOUR ORDER · CHOOSE A PICKUP SLOT · {IST.format(new Date(r.offer.slots[0] ?? Date.now())).split(",")[0].toUpperCase()}</h3>
          {r.offer.slots.length === 0 ? <p className="mono text-accent">THE COUNTER IS CLOSED FOR TODAY · WE WILL OPEN SLOTS FOR THE NEXT DAY</p> : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {r.offer.slots.map((s) => <li key={s}><button type="button" data-slot={s} disabled={!!busy} onClick={() => choose(s)} aria-label={`Pick up at ${hm(s)}`} className={cn("mono flex min-h-11 w-full items-center justify-center rounded-pill border px-3 transition-colors duration-[var(--t-fast)] hover:border-ink hover:bg-ink hover:text-[var(--bg)]", busy === s ? "border-ink bg-ink text-[var(--bg)]" : "border-line-strong")}>{hm(s)}</button></li>)}
            </ul>
          )}
        </div>
      )}
      {r.slot && r.code && (
        <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center" data-pickup-code>
          <div>
            <p className="mono text-fg-muted">PICKUP CODE · SHOW IT AT THE COUNTER</p>
            <p className="display mt-2 text-[clamp(56px,12vw,160px)] leading-[0.9] tracking-[0.06em]" aria-label={`Pickup code ${r.code.split("").join(" ")}`} data-code>{r.code}</p>
            <p className="mono mt-3 text-ink">COLLECT AT {hm(r.slot)} · {IST.format(new Date(r.slot)).split(",")[0].toUpperCase()}</p>
          </div>
          {r.qr && <div role="img" aria-label="Pickup QR code" className="w-[160px] bg-white p-2" dangerouslySetInnerHTML={{ __html: r.qr }} />}
        </div>
      )}
    </section>
  );
}

function SubstitutionCard({ s }: { s: WarehouseView["substitutions"][number] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<"yes" | "no" | null>(null);
  async function answer(accept: boolean) {
    setBusy(accept ? "yes" : "no");
    const r = await answerSubstitutionAction(s.id, accept).catch(() => ({ ok: false as const, message: "We could not save that. Try again." }));
    setBusy(null);
    if (!r.ok) return toast.error(r.message);
    toast.success(accept ? "Change accepted" : "Change declined. The house has been told."); router.refresh();
  }
  return (
    <section aria-label="One item changed" data-substitution-card={s.id} className="border-t border-accent pt-4">
      <p className="mono text-accent">ONE ITEM CHANGED</p>
      <p className="display mt-2 text-[clamp(22px,3.4vw,36px)] leading-tight">{s.fromName} → {s.toName}</p>
      <div className="mt-4 flex items-center gap-4"><GearImage item={{ name: s.fromName, category: s.fromCategory }} image={s.fromImage} width={112} framed /><span aria-hidden className="mono text-fg-muted">→</span><GearImage item={{ name: s.toName, category: s.toCategory }} image={s.toImage} width={112} framed /></div>
      <p className="mono tnum mt-4 text-ink" data-diff>PRICE {signed(s.priceDiffPaise)} · DEPOSIT {signed(s.depositDiffPaise)}</p>
      <div className="mt-4 flex flex-wrap gap-3"><Button variant="primary" loading={busy === "yes"} disabled={!!busy} onClick={() => answer(true)}>Accept</Button><Button loading={busy === "no"} disabled={!!busy} onClick={() => answer(false)}>Decline</Button></div>
    </section>
  );
}
