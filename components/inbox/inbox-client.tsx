"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Inbox as InboxIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/data";
import { Input, Textarea } from "@/components/ui/inputs";
import { GearImage } from "@/components/ui/gear-image";
import { Modal } from "@/components/ui/overlays";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
import { PageHeader } from "@/components/shell/house-shell";
import { IST, relativeWithClock } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";
import { parseRupeesToPaise, CATEGORY_LABEL } from "@/lib/validation/item";
import { cn } from "@/lib/utils";
import { approveAction, rejectAction } from "@/app/(house)/inbox/actions";

interface Line { id: string; itemId: string; name: string; serial: string; category: string; dayRatePaise: number; depositPaise: number; rentalPaise: number; availability: { available: true } | { available: false; message: string }; image: import("@/lib/gear-image").ResolvedImage | null }
export interface InboxItem { id: string; code: string; creatorName: string; socialHandle: string; createdAt: string; pickupAt: string; returnAt: string; days: number; fundingMode: string | null; lines: Line[]; rentalPaise: number; depositPaise: number }

const hasConflict = (r: InboxItem) => r.lines.some((l) => !l.availability.available);
const Kbd = ({ children }: { children: React.ReactNode }) => <kbd className="ml-1 hidden rounded-chip border border-current/30 px-1.5 font-mono text-[11px] opacity-70 transition-opacity group-data-[ready=false]/inbox:opacity-25 md:inline" aria-hidden>{children}</kbd>;

export function InboxClient({ requests }: { requests: InboxItem[] }) {
  const router = useRouter();
  const [selectedId, setSelectedId] = React.useState<string | null>(requests[0]?.id ?? null);
  const [detailOpen, setDetailOpen] = React.useState(false); // small screens: list first, then detail
  const [modal, setModal] = React.useState<"reject" | "partial" | null>(null);
  const [busy, setBusy] = React.useState(false);
  // False until the keyboard shortcuts are listening: the page can be read a moment before it can be driven, and the hints say so.
  const [ready, setReady] = React.useState(false);

  const selected = requests.find((r) => r.id === selectedId) ?? requests[0] ?? null;
  const index = selected ? requests.findIndex((r) => r.id === selected.id) : -1;

  const goTo = React.useCallback((i: number) => { const r = requests[i]; if (r) setSelectedId(r.id); }, [requests]);

  async function finish(result: { ok: boolean; message?: string }, success: string) {
    setBusy(false);
    if (!result.ok) { toast.error(result.message ?? "That did not go through."); router.refresh(); return false; }
    toast.success(success);
    setModal(null); setDetailOpen(false);
    const next = requests[index + 1] ?? requests[index - 1];
    setSelectedId(next?.id ?? null);
    router.refresh();
    return true;
  }

  const approveAll = React.useCallback(async () => {
    if (!selected || busy) return;
    if (hasConflict(selected)) return toast.error("Some items are not free for these dates. Approve part of the request instead.");
    setBusy(true);
    const r = await approveAction(selected.id, { kind: "all" }).catch(() => ({ ok: false as const, message: "We could not approve that. Try again." }));
    await finish(r, `Approved. Dates are held for ${selected.creatorName}.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, busy, index, requests]);

  // Keyboard: A approve, R reject, P partial, J/K or arrows to move. Ignored while typing or when a dialog is open.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true]") || document.querySelector("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "a") { e.preventDefault(); void approveAll(); }
      else if (k === "r" && selected) { e.preventDefault(); setModal("reject"); }
      else if (k === "p" && selected) { e.preventDefault(); setModal("partial"); }
      else if (k === "j" || e.key === "ArrowDown") { e.preventDefault(); goTo(Math.min(index + 1, requests.length - 1)); }
      else if (k === "k" || e.key === "ArrowUp") { e.preventDefault(); goTo(Math.max(index - 1, 0)); }
    };
    window.addEventListener("keydown", onKey);
    setReady(true);
    return () => window.removeEventListener("keydown", onKey);
  }, [approveAll, selected, index, requests.length, goTo]);

  return (
    <div data-ready={ready} className="group/inbox">
      <PageHeader title="Inbox" subtitle={requests.length === 0 ? "Nothing waiting for you." : `${requests.length} ${requests.length === 1 ? "request" : "requests"} waiting. Press A to approve, R to reject, P to approve part.`} />
      {requests.length === 0 || !selected ? (
        <EmptyState icon={<InboxIcon size={32} strokeWidth={1.5} />} title="Inbox is clear" body="New booking requests from creators will show up here." />
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-surface md:grid md:min-h-[560px] md:grid-cols-[340px_1fr]">
          <ul className={cn("divide-y divide-line md:block md:border-r md:border-line", detailOpen && "hidden")} aria-label="Requests">
            {requests.map((r) => (
              <li key={r.id}>
                <button type="button" aria-current={r.id === selected.id} onClick={() => { setSelectedId(r.id); setDetailOpen(true); }}
                  className={cn("flex min-h-[72px] w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-elevated", r.id === selected.id && "bg-iris-soft")}>
                  <span className="flex items-center justify-between gap-2"><span className="truncate font-medium">{r.creatorName}</span><span className="shrink-0 text-xs text-ink-2">{relativeWithClock(new Date(r.createdAt)).replace(/ · .*/, "")}</span></span>
                  <span className="flex items-center justify-between gap-2 text-xs text-ink-2"><span className="truncate"><span className="font-mono">{r.code}</span> · {r.lines.length} {r.lines.length === 1 ? "item" : "items"} · {IST.format(new Date(r.pickupAt)).split(",")[0]}</span><span className="tnum shrink-0">{formatInr(r.rentalPaise)}</span></span>
                  {hasConflict(r) && <StatusPill status="CONFLICT" />}
                </button>
              </li>
            ))}
          </ul>

          <section aria-label="Request details" className={cn("min-w-0 p-5", !detailOpen && "hidden md:block")}>
            <button type="button" onClick={() => setDetailOpen(false)} className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-2 hover:text-ink md:hidden"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Back to inbox</button>
            <Detail r={selected} busy={busy} onApprove={approveAll} onReject={() => setModal("reject")} onPartial={() => setModal("partial")} />
          </section>
        </div>
      )}

      {selected && <RejectModal open={modal === "reject"} onClose={() => setModal(null)} r={selected} busy={busy}
        onSubmit={async (reason) => { setBusy(true); const r = await rejectAction(selected.id, reason).catch(() => ({ ok: false as const, message: "We could not reject that. Try again." })); await finish(r, "Request rejected. The creator will see your reason."); }} />}
      {selected && <PartialModal open={modal === "partial"} onClose={() => setModal(null)} r={selected} busy={busy}
        onSubmit={async (ids, quote) => { setBusy(true); const r = await approveAction(selected.id, { kind: "partial", approvedLineIds: ids, quotePaise: quote }).catch(() => ({ ok: false as const, message: "We could not approve that. Try again." })); await finish(r, `Partly approved with a quote of ${formatInr(quote)}.`); }} />}
    </div>
  );
}

function Detail({ r, busy, onApprove, onReject, onPartial }: { r: InboxItem; busy: boolean; onApprove: () => void; onReject: () => void; onPartial: () => void }) {
  const conflict = hasConflict(r);
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading text-xl font-semibold">{r.creatorName}</h2>
        <p className="text-sm text-ink-2">{r.socialHandle} · <span className="font-mono">{r.code}</span> · requested {relativeWithClock(new Date(r.createdAt)).replace(/^Just now/, "just now")}</p>
      </div>
      <dl className="grid gap-4 text-sm sm:grid-cols-3">
        <div><dt className="text-xs text-ink-2">Pickup</dt><dd>{IST.format(new Date(r.pickupAt))}</dd></div>
        <div><dt className="text-xs text-ink-2">Return</dt><dd>{IST.format(new Date(r.returnAt))}</dd></div>
        <div><dt className="text-xs text-ink-2">Funding</dt><dd>{r.fundingMode === "AGENCY" ? "Agency pays rental" : "Creator pays"}</dd></div>
      </dl>
      <ul className="divide-y divide-line rounded-card border border-line" aria-label="Items requested">
        {r.lines.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <GearImage item={l} image={l.image} width={64} className="hidden sm:flex" />
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{l.name}</p><p className="text-xs text-ink-2"><span className="font-mono">{l.serial}</span> · {CATEGORY_LABEL[l.category as keyof typeof CATEGORY_LABEL] ?? l.category}</p>
              {!l.availability.available && <p className="mt-1 text-xs text-coral">{l.availability.message}</p>}</div>
            <div className="flex items-center gap-4"><StatusPill status={l.availability.available ? "AVAILABLE" : "CONFLICT"} /><div className="text-right text-xs tnum"><p className="text-sm">{formatInr(l.rentalPaise)}</p><p className="text-ink-2">Deposit {formatInr(l.depositPaise)}</p></div></div>
          </li>
        ))}
      </ul>
      <dl className="space-y-2 rounded-card border border-line p-4 text-sm">
        <div className="flex justify-between"><dt className="text-ink-2">Rental · {r.days} {r.days === 1 ? "day" : "days"}</dt><dd><Odometer paise={r.rentalPaise} /></dd></div>
        <div className="flex justify-between"><dt className="text-ink-2">Deposit to hold</dt><dd><Odometer paise={r.depositPaise} /></dd></div>
      </dl>
      {conflict && <p role="status" className="text-sm text-ink-2">Some items are not free for these dates, so you can approve part of this request or reject it.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="danger" disabled={busy} onClick={onReject}>Reject<Kbd>R</Kbd></Button>
        <Button disabled={busy} onClick={onPartial}>Approve part<Kbd>P</Kbd></Button>
        <Button variant="primary" loading={busy} disabled={conflict} onClick={onApprove}>Approve<Kbd>A</Kbd></Button>
      </div>
    </div>
  );
}

function RejectModal({ open, onClose, r, busy, onSubmit }: { open: boolean; onClose: () => void; r: InboxItem; busy: boolean; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = React.useState("");
  const [err, setErr] = React.useState<string>();
  React.useEffect(() => { if (open) { setReason(""); setErr(undefined); } }, [open]);
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Reject this request?" description={`${r.creatorName} will see your reason.`}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < 3) return setErr("Add a reason so the creator knows what happened."); onSubmit(reason.trim()); }}>
        <Textarea label="Reason" value={reason} onChange={(e) => { setReason(e.target.value); setErr(undefined); }} error={err} rows={3} placeholder="For example: the lens is booked for another shoot" autoFocus />
        <div className="flex justify-end gap-2"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" loading={busy}>Reject request</Button></div>
      </form>
    </Modal>
  );
}

function PartialModal({ open, onClose, r, busy, onSubmit }: { open: boolean; onClose: () => void; r: InboxItem; busy: boolean; onSubmit: (ids: string[], quotePaise: number) => void }) {
  const free = r.lines.filter((l) => l.availability.available);
  const [ids, setIds] = React.useState<string[]>(free.map((l) => l.id));
  const [quote, setQuote] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [err, setErr] = React.useState<string>();
  const computed = r.lines.filter((l) => ids.includes(l.id)).reduce((s, l) => s + l.rentalPaise, 0);
  React.useEffect(() => { if (open) { setIds(free.map((l) => l.id)); setTouched(false); setErr(undefined); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = touched ? quote : String(computed / 100);
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Approve part of this request" description="Choose what you can supply and quote for it.">
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const p = parseRupeesToPaise(shown);
        if (ids.length === 0) return setErr("Choose at least one item, or reject the request.");
        if (!p || p <= 0) return setErr("Enter a quote for the approved items, like 4,500.");
        onSubmit(ids, p);
      }}>
        <fieldset><legend className="mb-1.5 text-xs font-medium text-ink-2">Items to approve</legend>
          <ul className="space-y-1.5">
            {r.lines.map((l) => (
              <li key={l.id}>
                <label className={cn("flex min-h-11 items-center gap-3 rounded-control border border-line px-3 py-2", l.availability.available ? "cursor-pointer hover:bg-elevated has-[:checked]:border-iris has-[:checked]:bg-iris-soft" : "opacity-60")}>
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" disabled={!l.availability.available} checked={ids.includes(l.id)} onChange={(e) => { setErr(undefined); setIds((p) => (e.target.checked ? [...p, l.id] : p.filter((x) => x !== l.id))); }} />
                  <span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
                  {l.availability.available ? <span className="tnum text-xs text-ink-2">{formatInr(l.rentalPaise)}</span> : <StatusPill status="CONFLICT" />}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <Input label="Your quote for the rental (₹)" inputMode="decimal" value={shown} onChange={(e) => { setTouched(true); setQuote(e.target.value); setErr(undefined); }} error={err} hint={`List price for the chosen items is ${formatInr(computed)}.`} className="tnum" />
        <div className="flex justify-end gap-2"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Approve selected</Button></div>
      </form>
    </Modal>
  );
}
