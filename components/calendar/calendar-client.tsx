"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Hammer } from "lucide-react";
import { PageHeader } from "@/components/shell/house-shell";
import { Drawer } from "@/components/ui/overlays";
import { EmptyState } from "@/components/ui/data";
import { checkAvailability, unavailableMessage, type ItemStatus } from "@/lib/domain/availability";
import { addDays, IST, istDayStart } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

export interface CalItem { id: string; name: string; serial: string; category: string; status: ItemStatus }
export interface CalReservation {
  id: string; itemId: string; bookingId: string; code: string | null; status: string | null; creatorName: string | null;
  start: string; end: string; pickupAt: string; returnAt: string;
}

const DAY_MS = 86_400_000;
const DAY_W = 56; // px per day
const ROW_H = 60;
const HEAD_H = 72; // month line, weekday, date
const LABEL_W = 208;
const STATUS_LABEL: Record<string, string> = { APPROVED: "Approved", FUNDED: "Funded", PICKED_UP: "Out on shoot", RETURNED_PENDING_INSPECTION: "Awaiting inspection", INSPECTED: "Inspected", SETTLED: "Settled" };

const shiftKey = (key: string, days: number) => IST.dateKey(addDays(istDayStart(key), days));

export function CalendarClient({ fromKey, todayKey, days, bufferHours, items, reservations }: {
  fromKey: string; todayKey: string; days: number; bufferHours: number; items: CalItem[]; reservations: CalReservation[];
}) {
  const from = istDayStart(fromKey).getTime();
  const columns = Array.from({ length: days }, (_, i) => new Date(from + i * DAY_MS));
  const [detail, setDetail] = React.useState<CalReservation | null>(null);
  const item = (id: string) => items.find((i) => i.id === id);
  const detailItem = detail ? item(detail.itemId) : null;
  const gridW = days * DAY_W;

  const rangeLabel = `${IST.format(columns[0]).split(",")[0]} to ${IST.format(columns[days - 1]).split(",")[0]}`;

  return (
    <>
      <PageHeader title="Calendar" subtitle={rangeLabel}
        actions={
          <nav aria-label="Change dates" className="flex items-center gap-2">
            <Link href={`?from=${shiftKey(fromKey, -7)}`} aria-label="Previous week" className="flex size-11 items-center justify-center rounded-control border border-line-strong bg-surface hover:bg-elevated"><ChevronLeft size={18} strokeWidth={1.5} /></Link>
            <Link href="?" className="flex min-h-11 items-center rounded-control border border-line-strong bg-surface px-4 text-sm font-semibold hover:bg-elevated">Today</Link>
            <Link href={`?from=${shiftKey(fromKey, 7)}`} aria-label="Next week" className="flex size-11 items-center justify-center rounded-control border border-line-strong bg-surface hover:bg-elevated"><ChevronRight size={18} strokeWidth={1.5} /></Link>
          </nav>
        } />

      <Legend />

      {items.length === 0 ? (
        <EmptyState title="No items to show" body="Add items to your catalogue and their bookings will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-surface" role="region" aria-label="Booking calendar" tabIndex={0}>
          <div style={{ width: LABEL_W + gridW }}>
            {/* Header */}
            <div className="sticky top-0 z-20 flex border-b border-line bg-surface">
              <div className="sticky left-0 z-30 flex shrink-0 items-end border-r border-line bg-surface px-4 pb-2 text-xs font-medium text-ink-2" style={{ width: LABEL_W, height: HEAD_H }}>Item</div>
              <div className="flex" style={{ width: gridW }}>
                {columns.map((d, i) => {
                  const key = IST.dateKey(d);
                  const isToday = key === todayKey;
                  const dow = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }).format(d);
                  const day = Number(key.slice(8));
                  return (
                    <div key={key} style={{ width: DAY_W, height: HEAD_H }} className={cn("flex flex-col items-center justify-end pb-2 text-xs", isToday && "bg-iris-soft", (dow === "Sat" || dow === "Sun") && !isToday && "bg-sunken/50")}>
                      <span className="h-4 text-[10px] font-medium uppercase leading-4 text-ink-2">{i === 0 || day === 1 ? new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "Asia/Kolkata" }).format(d) : ""}</span>
                      <span className="text-ink-2">{dow}</span>
                      <span className={cn("tnum flex size-7 items-center justify-center rounded-full text-sm font-semibold", isToday ? "bg-iris text-iris-on" : "text-ink")} aria-label={isToday ? `${day}, today` : undefined}>{day}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rows */}
            {items.map((it) => (
              <Row key={it.id} item={it} from={from} gridW={gridW} columns={columns} todayKey={todayKey}
                reservations={reservations.filter((r) => r.itemId === it.id)} bufferHours={bufferHours} onOpen={setDetail} />
            ))}
          </div>
        </div>
      )}

      <Drawer open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title={detail?.code ?? "Booking"} description={detailItem?.name}>
        {detail && (
          <dl className="space-y-4 text-sm">
            <Field label="Renter" value={detail.creatorName ?? "Unknown"} />
            <Field label="Status" value={STATUS_LABEL[detail.status ?? ""] ?? detail.status ?? "Unknown"} />
            <Field label="Pickup" value={IST.format(new Date(detail.pickupAt))} />
            <Field label="Return" value={IST.format(new Date(detail.returnAt))} />
            <Field label="Item held until" value={`${IST.format(new Date(detail.end))} (${bufferHours} h buffer)`} />
            <Field label="Serial" value={detailItem?.serial ?? ""} mono />
          </dl>
        )}
      </Drawer>
    </>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return <div><dt className="text-xs text-ink-2">{label}</dt><dd className={cn("mt-0.5 text-base", mono && "font-mono text-sm")}>{value}</dd></div>;
}

function Legend() {
  return (
    <ul className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-2" aria-label="Legend">
      <li className="flex items-center gap-2"><span className="h-3 w-6 rounded-[4px] bg-iris" aria-hidden />Booked</li>
      <li className="flex items-center gap-2"><span className="hatched h-3 w-6 rounded-[4px] border border-iris" aria-hidden />Buffer after return</li>
      <li className="flex items-center gap-2"><span className="hatched h-3 w-6 rounded-[4px] border border-line-strong bg-[color-mix(in_srgb,var(--slate)_20%,transparent)]" aria-hidden />Under repair</li>
      <li className="flex items-center gap-2"><span className="h-3 w-6 rounded-[4px] bg-coral" aria-hidden />Conflict while dragging</li>
    </ul>
  );
}

function Row({ item, from, gridW, columns, todayKey, reservations, bufferHours, onOpen }: {
  item: CalItem; from: number; gridW: number; columns: Date[]; todayKey: string; reservations: CalReservation[]; bufferHours: number; onOpen: (r: CalReservation) => void;
}) {
  const todayIdx = columns.findIndex((d) => IST.dateKey(d) === todayKey);
  return (
    <div className="flex border-b border-line last:border-0" style={{ height: ROW_H }}>
      <div className="sticky left-0 z-10 flex shrink-0 flex-col justify-center border-r border-line bg-surface px-4" style={{ width: LABEL_W }}>
        <span className="truncate text-sm font-medium">{item.name}</span>
        <span className="font-mono text-xs text-ink-2">{item.serial}</span>
      </div>
      <div className="relative" style={{ width: gridW, backgroundImage: "linear-gradient(to right, var(--border-subtle) 1px, transparent 1px)", backgroundSize: `${DAY_W}px 100%` }}>
        {todayIdx >= 0 && <div aria-hidden className="absolute inset-y-0 bg-iris-soft" style={{ left: todayIdx * DAY_W, width: DAY_W }} />}
        {item.status === "UNDER_REPAIR" && (
          <div className="hatched absolute inset-1 flex items-center rounded-control border border-line-strong bg-[color-mix(in_srgb,var(--slate)_16%,transparent)]">
            <span className="sticky left-[216px] ml-3 inline-flex items-center gap-1.5 rounded-chip bg-surface px-2 py-1 text-xs font-medium text-ink-3"><Hammer size={14} strokeWidth={1.5} aria-hidden />Under repair</span>
          </div>
        )}
        {reservations.map((r) => (
          <Booking key={r.id} r={r} item={item} from={from} gridW={gridW} others={reservations.filter((o) => o.id !== r.id)} bufferHours={bufferHours} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function Booking({ r, item, from, gridW, others, bufferHours, onOpen }: {
  r: CalReservation; item: CalItem; from: number; gridW: number; others: CalReservation[]; bufferHours: number; onOpen: (r: CalReservation) => void;
}) {
  const px = (iso: string) => ((new Date(iso).getTime() - from) / DAY_MS) * DAY_W;
  const x0 = px(r.pickupAt), x1 = px(r.returnAt), x2 = px(r.end);
  const left = Math.max(0, x0), bookedW = Math.max(0, Math.min(x1, gridW) - left), bufW = Math.max(0, Math.min(x2, gridW) - Math.max(x1, 0));

  const [offset, setOffset] = React.useState(0); // in whole days
  const drag = React.useRef<{ startX: number; moved: boolean } | null>(null);

  const shifted = offset !== 0;
  const verdict = React.useMemo(() => {
    if (!shifted) return null;
    return checkAvailability({
      itemStatus: item.status, bufferHours,
      pickupAt: addDays(new Date(r.pickupAt), offset), returnAt: addDays(new Date(r.returnAt), offset),
      reservations: others.map((o) => ({ start: new Date(o.start), end: new Date(o.end) })),
    });
  }, [shifted, offset, item.status, bufferHours, r.pickupAt, r.returnAt, others]);
  const conflict = verdict && !verdict.available ? verdict : null;

  function finish() {
    if (verdict) {
      if (verdict.available) toast.success("Those dates are free", { description: "Moving a booking is not part of this version, so it stays where it is." });
      else toast.error(unavailableMessage(verdict.reason));
    }
    setOffset(0);
  }

  if (bookedW <= 0 && bufW <= 0) return null;
  const label = r.creatorName ?? r.code ?? "Booking";
  const description = `${label}, ${r.code ?? ""}, ${IST.format(new Date(r.pickupAt))} to ${IST.format(new Date(r.returnAt))}`;

  return (
    <button
      type="button"
      aria-label={description}
      aria-describedby={shifted ? `drag-${r.id}` : undefined}
      onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { startX: e.clientX, moved: false }; }}
      onPointerMove={(e) => {
        const d = drag.current; if (!d) return;
        const dx = e.clientX - d.startX;
        if (Math.abs(dx) > 4) d.moved = true;
        if (d.moved) setOffset(Math.round(dx / DAY_W));
      }}
      onPointerUp={() => { const d = drag.current; drag.current = null; if (d?.moved) finish(); else { setOffset(0); onOpen(r); } }}
      onPointerCancel={() => { drag.current = null; setOffset(0); }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); setOffset((o) => o + 1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); setOffset((o) => o - 1); }
        else if (e.key === "Escape") setOffset(0);
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (offset !== 0) finish(); else onOpen(r); }
      }}
      className="absolute top-2 flex touch-none select-none rounded-[8px] outline-offset-2"
      style={{ left, height: 44, width: bookedW + bufW, transform: `translateX(${offset * DAY_W}px)`, zIndex: shifted ? 5 : 1, transition: drag.current ? "none" : "transform 120ms var(--ease-standard)" }}
    >
      <span className={cn("flex min-w-0 items-center overflow-hidden rounded-l-[8px] px-2 text-xs font-semibold text-iris-on", conflict ? "bg-coral" : "bg-iris", bufW === 0 && "rounded-r-[8px]")} style={{ width: bookedW }}>
        <span className="truncate">{conflict ? "Not free" : label}</span>
      </span>
      {bufW > 0 && <span aria-hidden className={cn("hatched rounded-r-[8px] border", conflict ? "border-coral" : "border-iris")} style={{ width: bufW }} />}
      {shifted && <span id={`drag-${r.id}`} className="sr-only" aria-live="polite">{conflict ? unavailableMessage(conflict.reason) : "Free for these dates"}. Press Enter to check, Escape to cancel.</span>}
    </button>
  );
}
