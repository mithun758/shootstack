"use client";
import { useSpring } from "@/components/motion/use-spring";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Check, Minus, Plus } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { BookingStepper } from "@/components/ui/booking";
import { DateRangePicker, type Range } from "@/components/ui/date-range";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
import { Skeleton } from "@/components/ui/data";
import { bookingWindow, kitSummary, lineRentalPaise, rentalDays } from "@/lib/domain/pricing";
import { shootStatus } from "@/lib/domain/shoot-status";
import { IST } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";
import { CATEGORY_LABEL } from "@/lib/validation/item";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { cn } from "@/lib/utils";
import { requestBookingAction, updateKitAction } from "@/app/(creator)/shoots/[id]/actions";
import { FundingPanel, type FundingDTO } from "./funding-panel";
import { RentalPanel, type RentalDTO } from "./rental-panel";
import { BookingTracker } from "./booking-tracker";
import { BookingLocked } from "@/components/moments/booking-locked";
import { BriefScan, useKitReveal } from "@/components/moments/kit-reveal";

export interface FlowLine { id: string; itemId: string; name: string; category: string; serial: string; dayRatePaise: number; depositPaise: number; lineStatus: string }
export interface FlowBooking {
  id: string; code: string; status: string; houseName: string; pickupLocation: string;
  pickupAt: string | null; returnAt: string | null; fundingMode: string | null; quotePaise: number | null; rejectionReason: string | null; lines: FlowLine[];
  funding?: FundingDTO;
  rental?: RentalDTO;
  tracker?: { events: { step: number; at: string }[]; rentalPaise: number; deposit: { heldPaise: number; status: string } | { expectedPaise: number } };
}
export interface FlowAddable { id: string; name: string; category: string; dayRatePaise: number; depositPaise: number }

const STEPS = ["Brief", "Kit", "Dates and funding"];
const catLabel = (c: string) => CATEGORY_LABEL[c as keyof typeof CATEGORY_LABEL] ?? c;

export function ShootFlow({ brief, booking, addable, unavailableDays, canBook }: {
  brief: { id: string; shootType: string; notes: string | null; hasFile: boolean };
  booking: FlowBooking | null; addable: FlowAddable[]; unavailableDays: string[]; canBook: boolean;
}) {
  const typeLabel = SHOOT_TYPE_LABEL[brief.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? brief.shootType;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/shoots" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-2 hover:text-ink"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Shoots</Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl md:text-3xl">{typeLabel} shoot</h1>
          <StatusPill status={shootStatus(booking)} />
        </div>
        {booking && <p className="mt-1 text-sm text-ink-2"><span className="font-mono">{booking.code}</span> · {booking.houseName}</p>}
      </div>

      {!booking ? <WaitingForKit brief={brief} />
        : booking.status === "DRAFT" ? <Builder booking={booking} brief={brief} typeLabel={typeLabel} addable={addable} unavailableDays={unavailableDays} canBook={canBook} />
        : <RequestStatus booking={booking} />}
    </div>
  );
}

function WaitingForKit({ brief }: { brief: { shootType: string; notes: string | null; hasFile: boolean } }) {
  return (
    <>
      <BookingStepper steps={STEPS} current={1} />
      <section className="rounded-card border border-line bg-surface p-6" aria-live="polite">
        <h2 className="font-heading text-lg font-semibold">We are building your kit</h2>
        <p className="mt-1 max-w-prose text-ink-2">Our team is picking gear that fits your brief. You will get a notification when it is ready, usually within a few hours.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3" aria-hidden>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        {(brief.notes || brief.hasFile) && (
          <dl className="mt-6 space-y-2 border-t border-line pt-4 text-sm">
            {brief.notes && <div><dt className="text-xs text-ink-2">Your notes</dt><dd>{brief.notes}</dd></div>}
            {brief.hasFile && <div><dt className="text-xs text-ink-2">Brief</dt><dd>Uploaded</dd></div>}
          </dl>
        )}
      </section>
    </>
  );
}

// ───────────────────────── Summary (money and deposit always visible) ─────────────────────────

function Summary({ lines, days, quotePaise, className }: { lines: { id: string; name: string; dayRatePaise: number; depositPaise: number; muted?: boolean }[]; days: number | null; quotePaise?: number | null; className?: string }) {
  const sum = kitSummary(lines.filter((l) => !l.muted), days);
  const rental = quotePaise ?? sum.rentalPaise;
  const total = rental === null ? null : rental + sum.depositPaise;
  return (
    <aside aria-label="Kit summary" className={cn("rounded-card border border-line bg-surface p-4 shadow-elevated", className)}>
      <h2 className="font-heading text-base font-semibold">Your kit</h2>
      <ul className="mt-3 divide-y divide-line text-sm">
        {lines.map((l) => (
          <li key={l.id} className={cn("py-2.5", l.muted && "opacity-60")}>
            <div className="flex justify-between gap-3"><span className="min-w-0 truncate">{l.name}</span>{days !== null && <span className="tnum shrink-0">{l.muted ? "Not approved" : formatInr(lineRentalPaise(l.dayRatePaise, days))}</span>}</div>
            <div className="mt-0.5 flex justify-between gap-3 text-xs text-ink-2 tnum"><span>{formatInr(l.dayRatePaise)} / day</span><span>Deposit {formatInr(l.depositPaise)}</span></div>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
        <div className="flex justify-between"><dt className="text-ink-2">Rental{days !== null && quotePaise == null ? ` · ${days} ${days === 1 ? "day" : "days"}` : ""}{quotePaise != null ? " · quoted" : ""}</dt><dd>{rental === null ? <span className="text-ink-2">Choose dates</span> : <Odometer paise={rental} />}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-2">Deposit, held then returned</dt><dd><Odometer paise={sum.depositPaise} /></dd></div>
        <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total due</dt><dd>{total === null ? <span className="text-sm font-normal text-ink-2">Choose dates</span> : <Odometer paise={total} />}</dd></div>
      </dl>
    </aside>
  );
}

// ───────────────────────── Kit and dates ─────────────────────────

function Builder({ booking, brief, typeLabel, addable, unavailableDays, canBook }: { booking: FlowBooking; brief: { notes: string | null }; typeLabel: string; addable: FlowAddable[]; unavailableDays: string[]; canBook: boolean }) {
  const calmSpring = useSpring();
  const router = useRouter();
  const all = React.useMemo(() => [...booking.lines.map((l) => ({ id: l.itemId, name: l.name, category: l.category, dayRatePaise: l.dayRatePaise, depositPaise: l.depositPaise })), ...addable], [booking.lines, addable]);
  const original = booking.lines.map((l) => l.itemId);
  const [selected, setSelected] = React.useState<string[]>(original);
  const [step, setStep] = React.useState<1 | 2>(1);
  const [range, setRange] = React.useState<Range>({});
  const [funding, setFunding] = React.useState<"AGENCY" | "CREATOR" | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [showAdd, setShowAdd] = React.useState(false);

  const chosen = all.filter((i) => selected.includes(i.id));
  // Kit Reveal: the first time this kit is opened, the brief is scanned, the cards are dealt and the total rolls up from ₹0.
  const reveal = useKitReveal(booking.id, chosen.length);
  const shown = reveal.phase === "scan" ? [] : chosen;
  const pickupKey = range.from ? format(range.from, "yyyy-MM-dd") : "", returnKey = range.to ? format(range.to, "yyyy-MM-dd") : "";
  const win = range.from && range.to ? bookingWindow(pickupKey, returnKey) : null;
  const days = win?.ok ? win.days : null;
  const changed = selected.length !== original.length || selected.some((id) => !original.includes(id));
  const unavailable = React.useMemo(() => new Set(unavailableDays), [unavailableDays]);

  async function continueToDates() {
    setError(undefined);
    if (changed) {
      setBusy(true);
      const r = await updateKitAction(booking.id, selected).catch(() => ({ ok: false as const, message: "We could not save your kit. Try again." }));
      setBusy(false);
      if (!r.ok) return setError(r.message);
      router.refresh();
    }
    setStep(2);
  }

  async function submit() {
    setError(undefined);
    if (!win?.ok) return setError(win ? win.message : "Choose a pickup and a return date.");
    if (!funding) return setError("Choose how this shoot is funded.");
    setBusy(true);
    const r = await requestBookingAction({ bookingId: booking.id, pickupKey, returnKey, fundingMode: funding }).catch(() => ({ ok: false as const, message: "We could not send your request. Try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    toast.success("Request sent", { description: `${booking.houseName} will review it and let you know.` });
    router.refresh();
  }

  return (
    <>
      <BookingStepper steps={STEPS} current={step} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6 pb-24 lg:pb-0">
          {step === 1 ? (
            <section aria-labelledby="kit-h" className="space-y-4">
              <div><h2 id="kit-h" className="font-heading text-xl font-semibold">Review your kit</h2>
                <p className="mt-1 text-ink-2">Picked up from {booking.houseName}, {booking.pickupLocation}. Remove anything you do not need, or add more.</p></div>
              <BriefScan label={`${typeLabel} shoot brief`} notes={brief.notes} active={reveal.phase === "scan"} />
              <ul className="space-y-2">
                {chosen.map((i, n) => (
                  <motion.li key={i.id} initial={false} animate={{ opacity: reveal.phase === "scan" ? 0 : 1, y: reveal.phase === "scan" ? 16 : 0 }} transition={{ ...calmSpring, delay: reveal.phase === "deal" ? reveal.delay(n) : 0 }} className="flex items-center gap-3 rounded-card border border-line bg-surface p-3">
                    <div className="min-w-0 flex-1"><p className="truncate font-medium">{i.name}</p><p className="text-xs text-ink-2 tnum">{catLabel(i.category)} · {formatInr(i.dayRatePaise)} / day · Deposit {formatInr(i.depositPaise)}</p></div>
                    <Button variant="ghost" aria-label={`Remove ${i.name}`} disabled={chosen.length === 1} onClick={() => setSelected((s) => s.filter((x) => x !== i.id))}><Minus size={16} strokeWidth={1.5} aria-hidden />Remove</Button>
                  </motion.li>
                ))}
              </ul>
              {chosen.length === 1 && <p className="text-xs text-ink-2">A kit needs at least one item.</p>}
              {all.length > chosen.length && (
                <div>
                  <Button onClick={() => setShowAdd((v) => !v)} aria-expanded={showAdd}>{showAdd ? "Hide more gear" : `Add more from ${booking.houseName}`}</Button>
                  {showAdd && (
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {all.filter((a) => !selected.includes(a.id)).map((a) => (
                        <li key={a.id} className="flex items-center gap-3 rounded-card border border-line bg-surface p-3">
                          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{a.name}</p><p className="text-xs text-ink-2 tnum">{formatInr(a.dayRatePaise)} / day · Deposit {formatInr(a.depositPaise)}</p></div>
                          <Button aria-label={`Add ${a.name}`} onClick={() => setSelected((s) => [...s, a.id])}><Plus size={16} strokeWidth={1.5} aria-hidden />Add</Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {error && <p role="alert" className="text-sm text-coral">{error}</p>}
              <div className="flex justify-end"><Button variant="primary" loading={busy} onClick={continueToDates}>Continue to dates</Button></div>
            </section>
          ) : (
            <section aria-labelledby="dates-h" className="space-y-6">
              <div><h2 id="dates-h" className="font-heading text-xl font-semibold">Dates and funding</h2>
                <p className="mt-1 text-ink-2">Pickup and return are at 10:00 am. Hatched days are already booked for something in your kit.</p></div>
              <DateRangePicker value={range} onChange={(r) => { setRange(r); setError(undefined); }} unavailable={unavailable} />
              <p className="text-sm" aria-live="polite">
                {win?.ok ? <span>Pickup <b>{IST.format(win.pickupAt).split(",").slice(0, 2).join(",")}</b> · Return <b>{IST.format(win.returnAt).split(",").slice(0, 2).join(",")}</b> · {win.days} {win.days === 1 ? "day" : "days"}</span>
                  : win ? <span className="text-coral">{win.message}</span> : <span className="text-ink-2">{range.from ? "Now choose your return date." : "Choose your pickup date."}</span>}
              </p>
              <fieldset>
                <legend className="mb-2 text-xs font-medium text-ink-2">How is this funded?</legend>
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
                  {([["AGENCY", "Send to my agency", "We make a payment link for your agency to fund the rental."], ["CREATOR", "Pay myself", "You pay the rental and the deposit."]] as const).map(([v, title, body]) => (
                    <label key={v} className={cn("flex cursor-pointer gap-3 rounded-card border p-4 transition-colors ring-within focus-within:border-iris", funding === v ? "border-iris bg-iris-soft" : "border-line-strong bg-surface hover:border-ink-3")}>
                      <input type="radio" name="funding" value={v} checked={funding === v} onChange={() => setFunding(v)} className="sr-only" />
                      <span aria-hidden className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border", funding === v ? "border-iris bg-iris text-iris-on" : "border-line-strong")}>{funding === v && <Check size={12} strokeWidth={2.5} />}</span>
                      <span><span className="block font-medium">{title}</span><span className="block text-sm text-ink-2">{body}</span></span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-ink-2">You choose now. Payment opens once the house approves.</p>
              </fieldset>
              {!canBook && <p role="alert" className="text-sm text-coral">Your account is not verified yet, so you cannot send a request.</p>}
              {error && <p role="alert" className="text-sm text-coral">{error}</p>}
              <div className="flex flex-wrap justify-between gap-3">
                <Button onClick={() => setStep(1)}>Back to kit</Button>
                <Button variant="primary" loading={busy} disabled={!canBook || !win?.ok || !funding} onClick={submit}>Request booking</Button>
              </div>
            </section>
          )}
        </div>

        {/* Sticky on desktop; on mobile the same figures stay pinned to the bottom. */}
        <div className="hidden lg:block"><Summary className="sticky top-20" days={days} lines={shown} /></div>
        <MobileTotal chosen={shown} days={days} />
      </div>
    </>
  );
}

function MobileTotal({ chosen, days }: { chosen: { id: string; name: string; dayRatePaise: number; depositPaise: number }[]; days: number | null }) {
  const s = kitSummary(chosen, days);
  const [open, setOpen] = React.useState(false);
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface px-4 py-3 lg:hidden">
      {open && <div className="mb-3 max-h-[50dvh] overflow-y-auto"><Summary days={days} lines={chosen} className="border-0 p-0 shadow-none" /></div>}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-11 w-full items-center justify-between text-sm">
        <span className="text-ink-2">{open ? "Hide details" : "Kit summary"}</span>
        <span className="flex items-baseline gap-3 tnum"><span className="text-xs text-ink-2">Deposit</span><Odometer paise={s.depositPaise} /><span className="text-xs text-ink-2">Total</span>{s.totalPaise === null ? <span className="text-ink-2">Pick dates</span> : <Odometer paise={s.totalPaise} className="font-semibold" />}</span>
      </button>
    </div>
  );
}

// ───────────────────────── After the request is sent ─────────────────────────

function RequestStatus({ booking }: { booking: FlowBooking }) {
  const approved = booking.lines.filter((l) => l.lineStatus === "APPROVED");
  const partial = (booking.status === "APPROVED" || booking.status === "FUNDED") && approved.length > 0 && approved.length < booking.lines.length;
  const dayCount = booking.pickupAt && booking.returnAt ? rentalDays(new Date(booking.pickupAt), new Date(booking.returnAt)) : null;
  const rejected = booking.status === "REJECTED";
  const lines = booking.lines.map((l) => ({ ...l, muted: rejected || (booking.status !== "PENDING_APPROVAL" && l.lineStatus === "REJECTED") }));
  const message = {
    PENDING_APPROVAL: `${booking.houseName} is reviewing your request. We will let you know as soon as they decide.`,
    APPROVED: partial ? `${booking.houseName} approved part of your request, with a quote for those items.` : `${booking.houseName} approved your request. Your dates are held for you.`,
    FUNDED: "Your booking is funded and your dates are locked.",
    PICKED_UP: "Your gear is out with you.",
    RETURNED_PENDING_INSPECTION: "Your gear is back and being checked.",
    INSPECTED: "Your gear has been checked.",
    SETTLED: "This booking is complete.",
    REJECTED: `${booking.houseName} could not take this request.`,
    CANCELLED: "This request was cancelled.",
  }[booking.status] ?? "Your booking is in progress.";
  return (
    <>
      {booking.status === "FUNDED" && booking.pickupAt && booking.returnAt && <BookingLocked bookingId={booking.id} code={booking.code} pickupAt={booking.pickupAt} returnAt={booking.returnAt} />}
      {booking.tracker && <BookingTracker status={booking.status} houseName={booking.houseName} returnAt={booking.returnAt} {...booking.tracker} />}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="space-y-4" aria-live="polite">
          <div className="rounded-card border border-line bg-surface p-5">
            <h2 className="font-heading text-lg font-semibold">{rejected ? "Request not approved" : booking.status === "PENDING_APPROVAL" ? "Request sent" : "Request update"}</h2>
            <p className="mt-1 text-ink-2">{message}</p>
            {rejected && booking.rejectionReason && <p className="mt-3 rounded-control bg-sunken px-3 py-2 text-sm"><span className="text-xs text-ink-2">Their note</span><br />{booking.rejectionReason}</p>}
          </div>
          {booking.rental && <RentalPanel bookingId={booking.id} r={booking.rental} />}
          {booking.funding && <FundingPanel bookingId={booking.id} houseName={booking.houseName} pickupLabel={booking.pickupAt ? IST.format(new Date(booking.pickupAt)) : null} funding={booking.funding} />}
          {booking.pickupAt && booking.returnAt && (
            <dl className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:grid-cols-3 text-sm">
              <div><dt className="text-xs text-ink-2">Pickup</dt><dd>{IST.format(new Date(booking.pickupAt))}</dd></div>
              <div><dt className="text-xs text-ink-2">Return</dt><dd>{IST.format(new Date(booking.returnAt))}</dd></div>
              <div><dt className="text-xs text-ink-2">Funding</dt><dd>{booking.fundingMode === "AGENCY" ? "Agency pays rental" : "You pay"}</dd></div>
            </dl>
          )}
          <ul className="space-y-2">
            {booking.lines.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-3">
                <span className="min-w-0"><span className="block truncate font-medium">{l.name}</span><span className="block font-mono text-xs text-ink-2">{l.serial}</span></span>
                {(["APPROVED", "FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"].includes(booking.status)) && <StatusPill status={l.lineStatus === "APPROVED" ? "APPROVED" : "REJECTED"} />}
              </li>
            ))}
          </ul>
        </section>
        <Summary days={dayCount} lines={lines} quotePaise={booking.status !== "PENDING_APPROVAL" && booking.status !== "REJECTED" && booking.status !== "CANCELLED" ? booking.quotePaise : undefined} className="lg:sticky lg:top-20 lg:self-start" />
      </div>
    </>
  );
}
