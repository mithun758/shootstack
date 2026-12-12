"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { TextButton } from "@/components/ui/text-link";
import { DateRangePicker, type Range } from "@/components/ui/date-range";
import { Figure } from "@/components/ui/figure";
import { Odometer } from "@/components/ui/odometer";
import { StatusLabel } from "@/components/ui/status-pill";
import { GearImage } from "@/components/ui/gear-image";
import type { ResolvedImage } from "@/lib/gear-image";
import { Drawer } from "@/components/ui/overlays";
import type { ItemInfo, LineHandling } from "@/lib/db/gear-info";
import { Screen } from "@/components/shell/screen";
import { Dot } from "@/components/ui/mono";
import { bookingWindow, kitSummary, lineRentalPaise, rentalDays } from "@/lib/domain/pricing";
import { swapOptions } from "@/lib/domain/auto-kit";
import { extractBrief } from "@/lib/domain/brief-extract";
import { shootStatus } from "@/lib/domain/shoot-status";
import { IST } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";
import { CATEGORY_LABEL } from "@/lib/validation/item";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { cn } from "@/lib/utils";
import { EASE, duration } from "@/components/motion/presets";
import { addBriefAction, decideSuggestionAction, requestBookingAction, updateKitAction } from "@/app/(creator)/shoots/[id]/actions";
import { rebuildKitAction, resubmitIdAction } from "@/app/(creator)/shoots/[id]/kyc-actions";
import { FileField, Textarea } from "@/components/ui/inputs";
import { FundingPanel, type FundingDTO } from "./funding-panel";
import { RentalPanel, type RentalDTO } from "./rental-panel";
import { OrderTracker } from "./order-tracker";
import { ReadingView } from "./reading-view";
import { RequirementRows } from "./requirement-rows";
import { WarehousePanel } from "./warehouse-panel";
import type { WarehouseView } from "@/lib/db/warehouse-view";
import type { RequirementsView } from "@/lib/db/requirements-view";

export interface LineClash { nextFree: string | null; alternatives: { id: string; name: string }[] }
export interface FlowLine { must?: boolean; suggested?: boolean; clash?: LineClash | null; id: string; itemId: string; name: string; category: string; serial: string; dayRatePaise: number; depositPaise: number; lineStatus: string; image: ResolvedImage | null; components: string[]; itemStatus?: string; handling?: LineHandling | null }
export interface FlowBooking {
  id: string; code: string; status: string; houseName: string; pickupLocation: string;
  pickupAt: string | null; returnAt: string | null; fundingMode: string | null; quotePaise: number | null; rejectionReason: string | null; lines: FlowLine[];
  funding?: FundingDTO;
  rental?: RentalDTO;
  warehouse?: WarehouseView | null;
  tracker?: { events: { step: number; at: string }[]; rentalPaise: number; deposit: { heldPaise: number; status: string } | { expectedPaise: number } };
}
export interface FlowAddable { id: string; name: string; category: string; serial: string; dayRatePaise: number; depositPaise: number; image: ResolvedImage | null; components: string[] }
type Pick = FlowAddable & { unavailable?: boolean; must?: boolean; suggested?: boolean; clash?: LineClash | null };

const ORDER = ["CAMERA", "LENS", "LIGHTING", "GIMBAL", "AUDIO"];
const RANK = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : ORDER.length);
const catLabel = (c: string) => CATEGORY_LABEL[c as keyof typeof CATEGORY_LABEL] ?? c;
const LIVE = ["PENDING_APPROVAL", "APPROVED", "FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED"];

/** What the renter is looking at, from the brief to the settled deposit. One route, driven by where the order stands. */
export interface KycView { status: string; submittedAt: string; reason: string | null }

export function ShootFlow({ brief, booking, addable, unavailableDays, canBook, showReading, info, kyc, requirements = null }: {
  requirements?: RequirementsView | null;
  info: Record<string, ItemInfo>; kyc: KycView;
  brief: { id: string; shootType: string; notes: string | null; hasFile: boolean };
  booking: FlowBooking | null; addable: FlowAddable[]; unavailableDays: string[]; canBook: boolean; showReading?: boolean;
}) {
  const router = useRouter();
  const typeLabel = SHOOT_TYPE_LABEL[brief.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? brief.shootType;
  const [stage, setStage] = React.useState<"reading" | "kit" | "dates">(showReading && booking?.status === "DRAFT" ? "reading" : "kit");

  // The house, the agency and the bank all act without this page: look again every few seconds while the order is moving.
  React.useEffect(() => {
    if (!booking || !LIVE.includes(booking.status)) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 4000);
    return () => clearInterval(t);
  }, [booking, router]);

  const back = <Link href="/shoots" className="link-draw mono mb-6 inline-block min-h-6 text-ink-2">← Shoots</Link>;

  if (!booking) return <><MetaTop />{back}<WaitingForKit typeLabel={typeLabel} notes={brief.notes} hasFile={brief.hasFile} /></>;

  if (booking.status === "DRAFT") {
    if (stage === "reading") {
      const text = brief.notes ?? "";
      return (
        <>{back}
          <Screen eyebrow={`${typeLabel} shoot`} code={booking.code} step={2} total={7} title="Reading." titleLines={["Reading", "the brief."]} lede="Each field appears as we find it. Anything the brief does not say stays blank, and we never guess.">
            {requirements && <div className="mb-12"><p className="mono mb-3 text-fg-muted">WHAT WE BUILD FROM</p><RequirementRows {...requirements} /></div>}
            <ReadingView text={text} extracted={extractBrief(text)} typeLabel={typeLabel} onContinue={() => { setStage("kit"); window.history.replaceState(null, "", window.location.pathname); window.scrollTo({ top: 0 }); }} />
          </Screen>
        </>
      );
    }
    // The kit is edited in local state; when the server builds it again (a requirement changed, a brief was added) start from its new lines.
    const serverKey = `${requirements ? JSON.stringify([requirements.summary, requirements.values, requirements.overCapPaise]) : ""}|${booking.lines.filter((l) => l.suggested).map((l) => l.itemId).join()}`;
    return <>{back}<Builder key={serverKey} booking={booking} typeLabel={typeLabel} addable={addable} unavailableDays={unavailableDays} canBook={canBook} stage={stage} setStage={setStage} info={info} kyc={kyc} requirements={requirements} briefIsEmpty={brief.shootType === "custom" && !brief.notes} /></>;
  }
  return <>{back}<Placed booking={booking} typeLabel={typeLabel} /></>;
}

const MetaTop = () => null;

function WaitingForKit({ typeLabel, notes, hasFile }: { typeLabel: string; notes: string | null; hasFile: boolean }) {
  return (
    <Screen eyebrow={`${typeLabel} shoot`} step={3} total={7} title="Building your kit." titleLines={["Building", "your kit."]} lede="Our team is picking gear that fits your brief. You will get a notification when it is ready, usually within a few hours.">
      <div role="status" aria-live="polite" className="border-y border-line py-6">
        <p className="mono text-fg-muted">Waiting for the team</p>
        {(notes || hasFile) && <dl className="mt-4 space-y-2 text-sm">{notes && <div><dt className="mono text-fg-muted">Your notes</dt><dd className="mt-1 max-w-[62ch]">{notes}</dd></div>}{hasFile && <div><dt className="mono text-fg-muted">Brief</dt><dd>Uploaded</dd></div>}</dl>}
      </div>
    </Screen>
  );
}

// ───────────────────────── Kit, dates and checkout ─────────────────────────

function BriefAdder({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false), [text, setText] = React.useState(""), [busy, setBusy] = React.useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await addBriefAction(bookingId, text).catch(() => ({ ok: false as const, message: "We could not read that. Try again." }));
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    toast.success(r.added ? `${r.added} suggested ${r.added === 1 ? "item" : "items"} added below` : "Nothing new to suggest"); setOpen(false); setText(""); router.refresh();
  }
  return (
    <div className="mb-8" data-brief-adder>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="link-draw mono text-ink">{open ? "CLOSE" : "+ ADD A BRIEF · WE'LL SUGGEST WHAT'S MISSING"}</button>
      {open && <form onSubmit={go} className="mt-4 max-w-[40rem] space-y-3"><Textarea label="Paste the brief" rows={5} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" variant="primary" loading={busy}>Suggest items</Button></form>}
    </div>
  );
}

function Builder({ briefIsEmpty = false, requirements = null, booking, typeLabel, addable, unavailableDays, canBook, stage, setStage, info, kyc }: { briefIsEmpty?: boolean; requirements?: RequirementsView | null; info: Record<string, ItemInfo>; kyc: KycView; booking: FlowBooking; typeLabel: string; addable: FlowAddable[]; unavailableDays: string[]; canBook: boolean; stage: "kit" | "dates" | "reading"; setStage: (s: "reading" | "kit" | "dates") => void }) {
  const router = useRouter();
  const pool: Pick[] = React.useMemo(() => {
    const m = new Map<string, Pick>();
    for (const l of booking.lines) m.set(l.itemId, { id: l.itemId, name: l.name, category: l.category, serial: l.serial, dayRatePaise: l.dayRatePaise, depositPaise: l.depositPaise, must: l.must, suggested: l.suggested, clash: l.clash, image: l.image, components: l.components, unavailable: !!l.itemStatus && l.itemStatus !== "AVAILABLE" });
    for (const a of addable) if (!m.has(a.id)) m.set(a.id, a);
    return [...m.values()];
  }, [booking.lines, addable]);
  const original = [...booking.lines].sort((a, b) => RANK(a.category) - RANK(b.category) || a.name.localeCompare(b.name)).map((l) => l.itemId);
  const [selected, setSelected] = React.useState<string[]>(original);
  const [swapping, setSwapping] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const preview = useCursorPreview();
  const [adding, setAdding] = React.useState(false);
  const [range, setRange] = React.useState<Range>({});
  const [funding, setFunding] = React.useState<"AGENCY" | "CREATOR" | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const saving = React.useRef<Promise<unknown>>(Promise.resolve());
  const [unsaved, setUnsaved] = React.useState(0); // saves still on their way, so the screen can say so

  const chosen = selected.map((id) => pool.find((p) => p.id === id)).filter((p): p is Pick => !!p);
  const pickupKey = range.from ? format(range.from, "yyyy-MM-dd") : "", returnKey = range.to ? format(range.to, "yyyy-MM-dd") : "";
  const win = range.from && range.to ? bookingWindow(pickupKey, returnKey) : null;
  const days = win?.ok ? win.days : null;
  const sum = kitSummary(chosen, days);
  const perDay = chosen.reduce((t, i) => t + i.dayRatePaise, 0);
  const unavailable = React.useMemo(() => new Set(unavailableDays), [unavailableDays]);

  /** The screen changes now; the save follows in the background, in order, and rolls back if the house cannot cover it. */
  function change(next: string[]) {
    const prev = selected;
    setSelected(next);
    setUnsaved((n) => n + 1);
    saving.current = saving.current.then(() => updateKitAction(booking.id, next)).then((r) => {
      if (r && !r.ok) { setSelected(prev); toast.error(r.message); }
    }).catch(() => { setSelected(prev); toast.error("We could not save your kit. Try again."); }).finally(() => setUnsaved((n) => n - 1));
  }
  const swap = (from: string, to: string) => { setSwapping(null); change(selected.map((id) => (id === from ? to : id))); };

  async function toDates() {
    setError(undefined); setBusy(true);
    await saving.current;
    setBusy(false); setStage("dates"); window.scrollTo({ top: 0 });
  }
  async function place() {
    setError(undefined);
    if (!win?.ok) return setError(win ? win.message : "Choose a pickup and a return date.");
    if (!funding) return setError("Choose how this shoot is funded.");
    setBusy(true);
    await saving.current;
    const r = await requestBookingAction({ bookingId: booking.id, pickupKey, returnKey, fundingMode: funding }).catch(() => ({ ok: false as const, message: "We could not place your order. Try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    router.refresh();
    window.scrollTo({ top: 0 });
  }

  async function decideSug(itemId: string, accept: boolean) {
    const r = await decideSuggestionAction(booking.id, itemId, accept).catch(() => ({ ok: false as const, message: "We could not save that." }));
    if (!r.ok) return toast.error(r.message);
    router.refresh();
  }
  const kitStage = stage === "kit";
  const dayLabel = (k: string) => `${Number(k.slice(8, 10))} ${["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][Number(k.slice(5, 7)) - 1]}`;
  return (
    <Screen eyebrow={`${typeLabel} shoot · ${booking.houseName}`} code={booking.code} step={kitStage ? 3 : 4} total={7}
      title={kitStage ? "Your kit." : "Pick the days."} titleLines={kitStage ? ["Your", "kit."] : ["Pick the", "days."]}
      lede={kitStage ? `Built from your brief. Swap anything, and the total follows. Pickup is from ${booking.pickupLocation}.` : "Pickup and return are at 10:00 am. Struck-through days are already taken for something in your kit."}>
      {kitStage && requirements && <RequirementRows {...requirements} />}
      {kitStage && booking.status === "DRAFT" && briefIsEmpty && <BriefAdder bookingId={booking.id} />}
      {kitStage && requirements && requirements.pickupNote && <p className="mono -mt-6 mb-8 text-fg-muted" data-pickup-note>{requirements.pickupNote.toUpperCase()}</p>}
      <div className="mb-10 flex flex-wrap items-end gap-x-14 gap-y-6" aria-live="polite">
        {kitStage || days === null
          ? <><Figure paise={perDay} unit={`INR · PER DAY · ${chosen.length} ${chosen.length === 1 ? "ITEM" : "ITEMS"}`} /><Figure paise={sum.depositPaise} unit="INR · DEPOSIT, HELD" className="text-[clamp(32px,4vw,56px)] text-fg-muted" /></>
          : <><Figure paise={sum.totalPaise ?? 0} unit={`INR · ${days} ${days === 1 ? "DAY" : "DAYS"} · INCLUDES ${formatInr(sum.depositPaise)} DEPOSIT`} /></>}
      </div>

      {kitStage ? (
        <section aria-labelledby="kit-h" className="space-y-6" data-saving={unsaved > 0}>
          <h2 id="kit-h" className="sr-only">Items in your kit</h2>
          <ul className="border-t border-line">
            <AnimatePresence initial={false} mode="popLayout">
              {chosen.map((i) => (
                <motion.li key={i.id} layout="position" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: duration.slow, ease: EASE }} className="border-b border-line">
                  <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-4 sm:grid-cols-[96px_minmax(0,1fr)_auto_auto]">
                    <button type="button" aria-label={`Details for ${i.name}`} onClick={() => setOpen(i.id)} onMouseEnter={(e) => preview.show(i.id, e)} onMouseMove={preview.move} onMouseLeave={preview.hide} className="block">
                      <GearImage item={i} image={i.image} width={96} />
                    </button>
                    <div className="min-w-0">
                      <button type="button" onClick={() => setOpen(i.id)} className="link-draw block max-w-full truncate text-left text-[17px] font-medium">{i.name}</button>
                      <p className="mono mt-0.5 text-fg-muted">{catLabel(i.category)}{i.unavailable ? <span className="ml-3 text-accent" data-unavailable>● Unavailable · swap</span> : null}{info[i.id]?.quirk ? <span className="ml-3 text-accent">● Known quirk</span> : null}{i.must ? <span className="ml-3 text-ink" data-requested>● Requested</span> : null}{i.suggested ? <span className="ml-3 text-accent" data-suggested>● Suggested</span> : null}</p>
                      {i.clash && <p className="mono mt-1 text-accent" data-clash>UNAVAILABLE FOR YOUR DATES{i.clash.nextFree ? ` · NEXT FREE ${dayLabel(i.clash.nextFree)}` : ""}{i.clash.alternatives.length ? ` · CLOSEST FREE: ${i.clash.alternatives.map((a) => a.name).join(", ")}` : ""}</p>}
                    </div>
                    <p className="mono tnum col-start-2 sm:col-start-auto sm:text-right">{formatInr(i.dayRatePaise)} / day<br /><span className="text-fg-muted">Deposit {formatInr(i.depositPaise)}</span></p>
                    <div className="col-start-2 flex gap-5 sm:col-start-auto">
                      {i.suggested && <><TextButton aria-label={`Accept ${i.name}`} onClick={() => decideSug(i.id, true)}>Accept</TextButton><TextButton aria-label={`Dismiss ${i.name}`} onClick={() => decideSug(i.id, false)}>Dismiss</TextButton></>}
                      <TextButton aria-expanded={swapping === i.id || !!i.unavailable} aria-label={`Swap ${i.name}`} onClick={() => setSwapping(swapping === i.id ? null : i.id)}>Swap</TextButton>
                      <TextButton aria-label={`Remove ${i.name}`} disabled={chosen.length === 1} className="disabled:text-fg-muted" onClick={() => change(selected.filter((x) => x !== i.id))}>Remove</TextButton>
                    </div>
                  </div>
                  {(swapping === i.id || i.unavailable || i.clash) && (
                    <ul className="mb-4 ml-0 border-l border-accent pl-5 sm:ml-[112px]" aria-label={`Swap ${i.name} for`}>
                      {swapOptions(i, pool, selected).filter((o) => !o.unavailable).length === 0 && <li className="mono py-3 text-fg-muted">Nothing else of this kind is free</li>}
                      {swapOptions(i, pool, selected).filter((o) => !o.unavailable).map((o) => (
                        <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-5 border-b border-line py-2.5">
                          <span className="min-w-0 truncate">{o.name}</span><span className="mono tnum text-fg-muted">{formatInr(o.dayRatePaise)} / day</span>
                          <TextButton aria-label={`Use ${o.name}`} onClick={() => swap(i.id, o.id)}>Use</TextButton>
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {chosen.length === 1 && <p className="mono text-fg-muted">A kit needs at least one item.</p>}
          {chosen.some((c) => c.unavailable) && <p role="status" className="mono text-accent">● Something in your kit is unavailable. Swap it to carry on.</p>}

          {pool.length > chosen.length && (
            <div>
              <TextButton aria-expanded={adding} onClick={() => setAdding((v) => !v)}>{adding ? "Hide more gear" : `Add more from ${booking.houseName}`}</TextButton>
              {adding && (
                <ul className="mt-3 border-t border-line">
                  {pool.filter((a) => !selected.includes(a.id)).map((a) => (
                    <li key={a.id} className="grid grid-cols-[64px_minmax(0,1fr)_auto_auto] items-center gap-x-4 border-b border-line py-3">
                      <button type="button" aria-label={`Details for ${a.name}`} onClick={() => setOpen(a.id)}><GearImage item={a} image={a.image} width={64} /></button><button type="button" onClick={() => setOpen(a.id)} className="link-draw min-w-0 truncate text-left">{a.name}</button>
                      <span className="mono tnum hidden text-fg-muted sm:block">{formatInr(a.dayRatePaise)} / day</span>
                      <TextButton aria-label={`Add ${a.name}`} onClick={() => change([...selected, a.id].sort((x, y) => { const px = pool.find((p) => p.id === x)!, py = pool.find((p) => p.id === y)!; return RANK(px.category) - RANK(py.category) || px.name.localeCompare(py.name); }))}>Add</TextButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {error && <p role="alert" className="mono text-accent">Error · {error}</p>}
          <div className="flex items-center justify-between gap-4 pt-2"><p className="mono text-fg-muted" role="status">{unsaved > 0 ? "Saving…" : "Saved"}</p><Button variant="primary" size="lg" loading={busy} disabled={chosen.some((c) => c.unavailable)} onClick={toDates}>Continue to dates</Button></div>
        </section>
      ) : (
        <section aria-labelledby="dates-h" className="grid gap-12 lg:grid-cols-[auto_minmax(0,1fr)]">
          <h2 id="dates-h" className="sr-only">Dates and checkout</h2>
          <div className="space-y-5">
            <DateRangePicker value={range} onChange={(r) => { setRange(r); setError(undefined); }} unavailable={unavailable} />
            <p className="mono min-h-10 max-w-[460px]" aria-live="polite">
              {win?.ok ? <>Pickup <b className="font-medium">{IST.format(win.pickupAt).split(",").slice(0, 2).join(",")}</b> · Return <b className="font-medium">{IST.format(win.returnAt).split(",").slice(0, 2).join(",")}</b> · {win.days} {win.days === 1 ? "day" : "days"}</>
                : win ? <span className="text-accent">{win.message}</span> : <span className="text-fg-muted">{range.from ? "Now choose your return date." : "Choose your pickup date."}</span>}
            </p>
          </div>

          <div className="space-y-8">
            <fieldset>
              <legend className="mono mb-3 text-fg-muted">How is it funded?</legend>
              <div role="radiogroup" className="border-t border-line">
                {([["CREATOR", "Pay now", "You pay the rental and the deposit once the house approves."], ["AGENCY", "Send to my agency", "We make a link your agency pays for the rental. You pay the deposit."]] as const).map(([v, title, body]) => (
                  <label key={v} className={cn("ring-within group grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-5 border-b border-line py-5 transition-colors duration-[var(--t-fast)] hover:text-accent", funding === v && "text-ink")}>
                    <input type="radio" name="funding" value={v} checked={funding === v} onChange={() => setFunding(v)} className="sr-only" />
                    <Dot kind={funding === v ? "active" : "pending"} className="mt-2" />
                    <span><span className={cn("display block text-3xl", funding === v && "text-accent")}>{title}</span><span className="mono mt-1 block text-fg-muted">{body}</span></span>
                  </label>
                ))}
              </div>
              <p className="mono mt-3 text-fg-muted">The deposit is held, not spent. It comes back after the check.</p>
            </fieldset>

            {days !== null && (
              <dl className="mono border-t border-line" aria-label="What you will pay">
                <Row k={`Rental · ${days} ${days === 1 ? "day" : "days"}`} v={<Odometer paise={sum.rentalPaise ?? 0} />} />
                <Row k="Deposit, held then returned" v={<Odometer paise={sum.depositPaise} />} />
                <Row k="Total" v={<Odometer paise={sum.totalPaise ?? 0} />} strong />
              </dl>
            )}
            {!canBook && <KycNotice kyc={kyc} />}
            {error && <p role="alert" className="mono text-accent">Error · {error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="ghost" onClick={() => setStage("kit")}>← Back to kit</Button>
              <Button variant="primary" size="lg" loading={busy} disabled={!canBook || !win?.ok || !funding} onClick={place}>Place order</Button>
            </div>
          </div>
        </section>
      )}
      {preview.node(pool)}
      <ItemDrawer item={open ? pool.find((x) => x.id === open) ?? null : null} info={open ? info[open] : undefined} inKit={!!open && selected.includes(open)} onClose={() => setOpen(null)} onAdd={(id) => { change([...selected, id]); setOpen(null); }} />
    </Screen>
  );
}

function Row({ k, v, strong }: { k: React.ReactNode; v: React.ReactNode; strong?: boolean }) {
  return <div className={cn("flex items-baseline justify-between gap-4 border-b border-line py-3", strong && "text-[13px]")}><dt className="text-fg-muted">{k}</dt><dd className={cn("tnum", strong && "font-medium")}>{v}</dd></div>;
}

// ───────────────────────── Placed, then every stage after it ─────────────────────────

const HEADLINE: Record<string, [string, string[]]> = {
  PENDING_APPROVAL: ["Order placed.", ["Order", "placed."]], APPROVED: ["Approved.", ["Approved."]], FUNDED: ["Funded.", ["Funded."]],
  PICKED_UP: ["Out on shoot.", ["Out on", "shoot."]], RETURNED_PENDING_INSPECTION: ["Being checked.", ["Being", "checked."]], INSPECTED: ["Checked.", ["Checked."]],
  SETTLED: ["Settled.", ["Settled."]], REJECTED: ["Not approved.", ["Not", "approved."]], CANCELLED: ["Cancelled.", ["Cancelled."]],
};

function Placed({ booking, typeLabel }: { booking: FlowBooking; typeLabel: string }) {
  const approved = booking.lines.filter((l) => l.lineStatus === "APPROVED");
  const partial = (booking.status === "APPROVED" || booking.status === "FUNDED") && approved.length > 0 && approved.length < booking.lines.length;
  const dayCount = booking.pickupAt && booking.returnAt ? rentalDays(new Date(booking.pickupAt), new Date(booking.returnAt)) : null;
  const rejected = booking.status === "REJECTED";
  const lines = booking.lines.map((l) => ({ ...l, muted: rejected || (booking.status !== "PENDING_APPROVAL" && l.lineStatus === "REJECTED") }));
  const [title, titleLines] = HEADLINE[booking.status] ?? ["Your order.", ["Your", "order."]];
  const step = { PENDING_APPROVAL: 5, APPROVED: 6, FUNDED: 6 }[booking.status] ?? 7;
  const message = {
    PENDING_APPROVAL: `${booking.houseName} is reviewing your order. We will tell you the moment they decide.`,
    APPROVED: partial ? `${booking.houseName} approved part of your order, with a quote for those items.` : `${booking.houseName} approved your order. Your dates are held.`,
    FUNDED: "Everything is paid, and your dates are locked.",
    PICKED_UP: "Your gear is out with you.",
    RETURNED_PENDING_INSPECTION: "Your gear is back and being checked.",
    INSPECTED: "Your gear has been checked.",
    SETTLED: "This order is complete.",
    REJECTED: `${booking.houseName} could not take this order.`,
    CANCELLED: "This order was cancelled.",
  }[booking.status] ?? "Your order is in progress.";
  const quote = booking.status !== "PENDING_APPROVAL" && booking.status !== "REJECTED" && booking.status !== "CANCELLED" ? booking.quotePaise : undefined;
  const justPlaced = booking.status === "PENDING_APPROVAL";

  return (
    <Screen eyebrow={`${typeLabel} shoot · ${booking.houseName}`} code={booking.code} step={step} total={7} title={title} titleLines={titleLines} lede={message}
      actions={<StatusLabel status={shootStatus(booking)} />}>
      {justPlaced && (
        <div className="mb-12 border-y border-ink py-8" data-testid="order-code">
          <p className="mono flex items-center gap-3 text-fg-muted"><span aria-hidden className="pulse-once inline-block size-[9px] rounded-pill bg-accent" />Placed</p>
          <p className="display mt-3 text-[clamp(56px,13vw,200px)] leading-[0.85]" aria-label={`Order code ${booking.code}`}>{booking.code}</p>
        </div>
      )}
      {booking.warehouse && <div className="mb-12"><WarehousePanel bookingId={booking.id} w={booking.warehouse} /></div>}
      <ImageStrip lines={lines} />
      {booking.tracker && <OrderTracker status={booking.status} houseName={booking.houseName} returnAt={booking.returnAt} {...booking.tracker} substep={booking.warehouse?.packing ? `PACKING · ${booking.warehouse.packing.done} / ${booking.warehouse.packing.total}` : booking.warehouse?.ready ? (booking.warehouse.ready.slot ? "READY · SLOT CHOSEN" : "READY · CHOOSE A PICKUP SLOT") : null} />}
      <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0 space-y-10" aria-live="polite">
          {rejected && booking.rejectionReason && <div className="border-y border-line py-4"><p className="mono text-fg-muted">Their note</p><p className="mt-1 text-[17px]">{booking.rejectionReason}</p></div>}
          {rejected && <RebuildAction bookingId={booking.id} mode="rebuild" />}
          {partial && (
            <section aria-labelledby="notapproved-h" className="border-t border-accent pt-4" data-partial>
              <h3 id="notapproved-h" className="mono font-normal text-accent">● Not approved</h3>
              <ul className="mt-2 border-t border-line">
                {booking.lines.filter((l) => l.lineStatus === "REJECTED").map((l) => (
                  <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 border-b border-line py-3">
                    <span className="min-w-0"><span className="block truncate">{l.name}</span><span className="mono block text-fg-muted">{booking.rejectionReason ?? "Not approved for these dates"}</span></span>
                    <StatusLabel status="REJECTED" />
                  </li>
                ))}
              </ul>
              <div className="mt-4"><RebuildAction bookingId={booking.id} mode="swap" /></div>
            </section>
          )}
          {booking.rental && <RentalPanel bookingId={booking.id} r={booking.rental} />}
          {booking.funding && <FundingPanel bookingId={booking.id} houseName={booking.houseName} pickupLabel={booking.pickupAt ? IST.format(new Date(booking.pickupAt)) : null} funding={booking.funding} />}
          {booking.pickupAt && booking.returnAt && (
            <dl className="grid gap-6 border-t border-line pt-5 sm:grid-cols-3">
              <div><dt className="mono text-fg-muted">Pickup</dt><dd className="mt-1">{IST.format(new Date(booking.pickupAt))}</dd></div>
              <div><dt className="mono text-fg-muted">Return</dt><dd className="mt-1">{IST.format(new Date(booking.returnAt))}</dd></div>
              <div><dt className="mono text-fg-muted">Funding</dt><dd className="mt-1">{booking.fundingMode === "AGENCY" ? "Agency pays rental" : "You pay"}</dd></div>
            </dl>
          )}
        </section>
        <aside aria-label="Your kit" className="min-w-0">
          <h2 className="mono mb-3 font-normal text-fg-muted">Your kit</h2>
          <ul className="border-t border-line">
            {lines.map((l) => (
              <li key={l.id} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-line py-3", l.muted && "text-fg-muted")}>
                <span className="min-w-0"><span className="block truncate">{l.name}</span><span className="mono block text-fg-muted">{l.serial} · {formatInr(l.dayRatePaise)} / day</span></span>
                <span className="mono tnum text-right">{booking.status === "PENDING_APPROVAL" || booking.status === "CANCELLED" ? "" : l.lineStatus === "APPROVED" ? <StatusLabel status="APPROVED" /> : <StatusLabel status="REJECTED" />}{dayCount !== null && !l.muted && booking.status === "PENDING_APPROVAL" ? formatInr(lineRentalPaise(l.dayRatePaise, dayCount)) : ""}</span>
              </li>
            ))}
          </ul>
          <Totals lines={lines} days={dayCount} quotePaise={quote} />
        </aside>
      </div>
    </Screen>
  );
}

function Totals({ lines, days, quotePaise }: { lines: { dayRatePaise: number; depositPaise: number; muted?: boolean }[]; days: number | null; quotePaise?: number | null }) {
  const sum = kitSummary(lines.filter((l) => !l.muted), days);
  const rental = quotePaise ?? sum.rentalPaise;
  return (
    <dl className="mono">
      <Row k={`Rental${days !== null && quotePaise == null ? ` · ${days} ${days === 1 ? "day" : "days"}` : ""}${quotePaise != null ? " · quoted" : ""}`} v={rental === null ? "—" : <Odometer paise={rental} />} />
      <Row k="Deposit, held then returned" v={<Odometer paise={sum.depositPaise} />} />
      <Row k="Total due" v={rental === null ? "—" : <Odometer paise={rental + sum.depositPaise} />} strong />
    </dl>
  );
}

// ───────────────────────── Gear: the hover preview and the item drawer ─────────────────────────

/** A 320 px preview that follows the pointer with a slight lag. Pointer devices only: on touch, the image opens the drawer. */
function useCursorPreview() {
  const [target, setTarget] = React.useState<{ id: string; x: number; y: number } | null>(null);
  const [pos, setPos] = React.useState({ x: 0, y: 0 });
  const raf = React.useRef<number | null>(null);
  const goal = React.useRef({ x: 0, y: 0 });
  const fine = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches && document.documentElement.classList.contains("js");

  const loop = React.useCallback(() => {
    setPos((p) => {
      const nx = p.x + (goal.current.x - p.x) * 0.2, ny = p.y + (goal.current.y - p.y) * 0.2;
      return Math.abs(nx - goal.current.x) < 0.5 && Math.abs(ny - goal.current.y) < 0.5 ? goal.current : { x: nx, y: ny };
    });
    raf.current = requestAnimationFrame(loop);
  }, []);
  React.useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);

  return {
    show(id: string, e: React.MouseEvent) {
      if (!fine()) return;
      goal.current = { x: e.clientX, y: e.clientY }; setPos(goal.current); setTarget({ id, x: e.clientX, y: e.clientY });
      if (!raf.current) raf.current = requestAnimationFrame(loop);
    },
    move(e: React.MouseEvent) { goal.current = { x: e.clientX, y: e.clientY }; },
    hide() { setTarget(null); if (raf.current) { cancelAnimationFrame(raf.current); raf.current = null; } },
    node(pool: Pick[]) {
      const item = target ? pool.find((p) => p.id === target.id) : null;
      if (!item) return null;
      const left = Math.min(pos.x + 28, (typeof window !== "undefined" ? window.innerWidth : 1440) - 340);
      return <div aria-hidden data-preview className="pointer-events-none fixed z-50 border border-ink bg-stage" style={{ left, top: Math.max(8, pos.y - 120), width: 320 }}><GearImage item={item} image={item.image} width={320} large priority /></div>;
    },
  };
}

function ItemDrawer({ item, info, inKit, onClose, onAdd }: { item: Pick | null; info?: ItemInfo; inKit: boolean; onClose: () => void; onAdd: (id: string) => void }) {
  const open = !!item;
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} title={item?.name ?? "Item"} description={item ? `${catLabel(item.category)} · ${item.serial}` : undefined}>
      {item && (
        <div className="space-y-8">
          <GearImage item={item} image={item.image} width={400} aspect={4 / 3} large className="w-full" />
          <dl className="border-t border-line">
            <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 border-b border-line py-3"><dt className="mono text-fg-muted">Day rate</dt><dd className="mono tnum text-right">{formatInr(item.dayRatePaise)}</dd></div>
            <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 border-b border-line py-3"><dt className="mono text-fg-muted">Deposit</dt><dd className="mono tnum text-right">{formatInr(item.depositPaise)}</dd></div>
            <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 border-b border-line py-3"><dt className="mono text-fg-muted">In the box</dt><dd className="text-right text-sm">{item.components.join(", ") || "—"}</dd></div>
            <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 border-b border-line py-3"><dt className="mono text-fg-muted">Last handover</dt><dd className="mono tnum text-right">{info?.lastHandover ? `${IST.format(new Date(info.lastHandover.at)).split(",")[0]} · ${info.lastHandover.phase === "PICKUP" ? "OUT" : "BACK"} · ${info.lastHandover.condition === "OK" ? "OK" : "DAMAGE"}` : "NONE YET"}</dd></div>
          </dl>
          {info?.quirk && (
            <section aria-labelledby="quirk-h" className="border-y border-accent py-4">
              <h3 id="quirk-h" className="mono font-normal text-accent">● Known quirk</h3>
              <p className="mt-2 text-[17px]">{info.quirk.text}</p>
              <p className="mono mt-1 text-fg-muted">{info.quirk.kind === "TIP" ? "Usage tip" : "From the last return"} · {IST.format(new Date(info.quirk.at)).split(",")[0]}</p>
            </section>
          )}
          {inKit ? <p className="mono text-fg-muted">In your kit</p> : <Button variant="primary" onClick={() => onAdd(item.id)}>Add to kit</Button>}
        </div>
      )}
    </Drawer>
  );
}

/** The kit as a row of pictures, always in the same order. Once staff start handling the gear, each carries its own mono status. */
function ImageStrip({ lines }: { lines: (FlowLine & { muted?: boolean })[] }) {
  const sorted = [...lines].sort((a, b) => RANK(a.category) - RANK(b.category) || a.name.localeCompare(b.name));
  return (
    <section aria-label="Your kit in pictures" className="mb-12">
      <ul className="flex gap-6 overflow-x-auto border-t border-line pt-5 pb-2">
        {sorted.map((l) => (
          <li key={l.id} data-line={l.itemId} className={cn("w-[132px] shrink-0", l.muted && "text-fg-muted")}>
            <GearImage item={l} image={l.image} width={132} />
            <p className="mt-2 truncate text-sm">{l.name}</p>
            <p className={cn("mono mt-1 flex items-center gap-1.5", l.handling === "DAMAGE" ? "text-accent" : l.handling === "OK" ? "text-ink" : "text-fg-muted")} data-handling={l.handling ?? undefined}>
              {l.handling ? <><span aria-hidden className={cn("inline-block size-[7px] shrink-0 rounded-pill border", l.handling === "DAMAGE" ? "border-accent bg-accent" : l.handling === "OK" ? "border-ink bg-ink" : "border-fg-muted")} />{l.handling}</> : "\u00a0"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * A renter whose ID is not yet approved can build a kit and see prices, but cannot place the order. While it is being checked
 * this says so with the time they sent it; if it was rejected it says why and lets them send a new one.
 */
function KycNotice({ kyc }: { kyc: KycView }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const rejected = kyc.status === "REJECTED";
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(undefined);
    const r = await resubmitIdAction(new FormData(e.currentTarget)).catch(() => ({ ok: false as const, message: "We could not send that. Try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    toast.success("Sent. We will check your ID and tell you."); router.refresh();
  }
  return (
    <section aria-labelledby="kyc-h" className="border-y border-accent py-4" data-kyc={kyc.status}>
      <h3 id="kyc-h" className="mono flex items-center gap-2 font-normal text-accent"><span aria-hidden className="inline-block size-[7px] rounded-pill bg-accent" />{rejected ? "ID not accepted" : "Verification pending"}</h3>
      {rejected ? (
        <form onSubmit={send} className="mt-3 space-y-3">
          <p className="text-[17px]">{kyc.reason ?? "We could not read your ID clearly."}</p>
          <FileField name="idDocument" label="Re-upload ID" accept="image/jpeg,image/png,image/webp,application/pdf" hint="JPEG, PNG, WebP or PDF, up to 5 MB." />
          {error && <p role="alert" className="mono text-accent">Error · {error}</p>}
          <Button type="submit" variant="secondary" loading={busy}>Send ID again</Button>
        </form>
      ) : (
        <p className="mt-2 text-[17px] text-ink-2">We are checking your ID, usually within a day. You can finish your kit now, and place the order the moment you are verified.</p>
      )}
      <p className="mono tnum mt-2 text-fg-muted">Submitted {IST.format(new Date(kyc.submittedAt)).replace(",", " ·")}</p>
    </section>
  );
}

function RebuildAction({ bookingId, mode }: { bookingId: string; mode: "rebuild" | "swap" }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  async function go() {
    setBusy(true);
    const r = await rebuildKitAction(bookingId, mode).catch(() => ({ ok: false as const, message: "That did not go through. Try again." }));
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    router.push(`/shoots/${r.briefId}`);
  }
  return <Button variant={mode === "swap" ? "secondary" : "primary"} loading={busy} onClick={go}>{mode === "swap" ? "Swap item" : "Rebuild kit"}</Button>;
}
