"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { GearImage } from "@/components/ui/gear-image";
import { Odometer } from "@/components/ui/odometer";
import { Dot } from "@/components/ui/mono";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/overlays";
import { Textarea } from "@/components/ui/inputs";
import { reportIssueAction } from "@/app/(creator)/shoots/[id]/kyc-actions";
import { IST } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";
import { rentalBarState, type RentalBarState } from "@/lib/domain/tracker";
import { cn } from "@/lib/utils";
import type { ResolvedImage } from "@/lib/gear-image";

export interface StripLine { itemId: string; name: string; category: string; image: ResolvedImage | null }

/** "DUE BACK IN 1D 4H" while there is time, "DUE IN 3H 20M" on the last day. Pure, so it is easy to test. */
export function dueIn(returnAt: Date, now: Date): string {
  const mins = Math.max(0, Math.floor((returnAt.getTime() - now.getTime()) / 60_000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  return d > 0 ? `${d}D ${h}H` : h > 0 ? `${h}H ${m}M` : `${m}M`;
}

/**
 * Stays at the foot of every renter screen while an order is out: the kit as pictures, how long is left, the deposit still
 * held, and a way to tell the house about a problem. It turns to OVERDUE, with the late fee running, once the return is past.
 */
export function RentalStrip({ bookingId, title, returnAt, depositPaise, href, lateFeePaise, lateRatePaise, lines }: {
  bookingId: string; title: string; returnAt: string; depositPaise: number; href: string; lateFeePaise: number; lateRatePaise: number; lines: StripLine[];
}) {
  const due = React.useMemo(() => new Date(returnAt), [returnAt]);
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 30_000); return () => window.clearInterval(t); }, []);
  const state: RentalBarState = rentalBarState(now, due);
  const label = state === "overdue" ? "Overdue" : state === "due" ? "Due today" : "Out on shoot";
  const [open, setOpen] = React.useState(false);
  const [item, setItem] = React.useState(lines[0]?.itemId ?? "");
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [reported, setReported] = React.useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(undefined);
    const r = await reportIssueAction({ bookingId, itemId: item, text }).catch(() => ({ ok: false as const, message: "That did not go through. Try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    const when = IST.format(new Date(r.at)).replace(",", " ·");
    setReported(when); setOpen(false); setText(""); toast.success(`Reported ${when}. The house can see it.`);
  }

  return (
    <aside aria-label="Your rental right now" data-state={state} className="border-t border-ink bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-[14px]">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 md:px-8">
        <Link href={href} className="flex min-h-14 min-w-0 flex-1 items-center gap-5 transition-colors duration-[var(--t-fast)] hover:text-accent">
          <span className={cn("mono flex shrink-0 items-center gap-2", state === "ontime" ? "text-ink" : "text-accent")}><Dot kind={state === "ontime" ? "done" : "active"} />{label}</span>
          <span className="hidden shrink-0 items-center gap-2 sm:flex" aria-hidden>{lines.slice(0, 5).map((l) => <GearImage key={l.itemId} item={l} image={l.image} width={48} />)}</span>
          <span className="min-w-0 text-left">
            <span className="block truncate text-sm font-medium">{title}</span>
            <span className="mono tnum block text-fg-muted">
              {state === "overdue"
                ? `OVERDUE · LATE FEE ${formatInr(lateRatePaise)}/DAY${lateFeePaise > 0 ? ` · Late fee ${formatInr(lateFeePaise)}` : ""}`
                : `DUE BACK IN ${dueIn(due, now)} · ${IST.format(due).replace(",", " ·")}`}
            </span>
          </span>
        </Link>
        <span className="text-right"><Odometer paise={depositPaise} className="text-sm font-semibold" /><span className="mono block text-fg-muted">Deposit held</span></span>
        <button type="button" onClick={() => setOpen(true)} className="link-draw mono min-h-11 text-ink">Report issue</button>
        {reported && <span className="mono text-fg-muted" role="status">Reported {reported}</span>}
      </div>
      <Drawer open={open} onOpenChange={setOpen} title="Report an issue" description={`${title} · tell the house early`}>
        <form onSubmit={send} className="space-y-6">
          <div className="space-y-1">
            <label htmlFor="issue-item" className="mono text-fg-muted">Which item</label>
            <select id="issue-item" value={item} onChange={(e) => setItem(e.target.value)} className="min-h-11 w-full border-0 border-b border-line-strong bg-transparent px-0 text-[16px] focus-visible:outline-none">
              {lines.map((l) => <option key={l.itemId} value={l.itemId}>{l.name}</option>)}
            </select>
          </div>
          <Textarea label="What happened" rows={4} value={text} onChange={(e) => setText(e.target.value)} hint="A line or two is enough. It is added to the item's passport." />
          {error && <p role="alert" className="mono text-accent">Error · {error}</p>}
          <div className="flex justify-end"><Button type="submit" variant="primary" loading={busy} disabled={text.trim().length < 5}>Send report</Button></div>
        </form>
      </Drawer>
    </aside>
  );
}
