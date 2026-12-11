"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/data";
import { Input, Textarea } from "@/components/ui/inputs";
import { Modal, Drawer } from "@/components/ui/overlays";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
import { PageHeader } from "@/components/shell/house-shell";
import { formatInr } from "@/lib/domain/money";
import { IST, relativeWithClock } from "@/lib/domain/time";
import { parseRupeesToPaise } from "@/lib/validation/item";
import { cn } from "@/lib/utils";
import type { ReturnRow, getReturnDetail } from "@/lib/db/inspections";
import { loadReturnAction, raiseConcernAction, releaseDepositAction, retryRefundAction, settleConcernAction } from "@/app/(house)/concerns/actions";
import { BeforeAfter, Thumb, type Photo } from "./photos";

type Detail = NonNullable<Awaited<ReturnType<typeof getReturnDetail>>>;

const rowStatus = (r: ReturnRow) => r.refundPending ? "REFUND_PENDING" : r.concern?.status === "OPEN" ? "CONCERN_OPEN" : r.concern?.status === "CREATOR_RESPONDED" ? "RESPONDED" : r.status === "SETTLED" ? "SETTLED" : r.hasDamage ? "DAMAGED" : "READY";

export function ReturnsClient({ awaiting, refundPending, settled }: { awaiting: ReturnRow[]; refundPending: ReturnRow[]; settled: ReturnRow[] }) {
  const [openId, setOpenId] = React.useState<string | null>(null);
  const section = (title: string, rows: ReturnRow[], id: string) => rows.length > 0 && (
    <section aria-labelledby={id} className="mb-8">
      <h2 id={id} className="mb-3 font-heading text-lg font-semibold">{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => setOpenId(r.id)} className="flex min-h-[72px] w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-elevated">
              <span className="min-w-0">
                <span className="block font-medium">{r.renterName}</span>
                <span className="block text-xs text-ink-2"><span className="font-mono">{r.code}</span>{r.returnedAt ? ` · back ${relativeWithClock(new Date(r.returnedAt))}` : ""}{r.lateFeePaise > 0 ? ` · late fee ${formatInr(r.lateFeePaise)}` : ""}</span>
              </span>
              <span className="flex items-center gap-4"><span className="tnum text-sm text-ink-2">{r.deposit ? `Deposit ${formatInr(r.deposit.heldPaise)}` : ""}</span><StatusPill status={rowStatus(r)} /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
  const none = awaiting.length + refundPending.length + settled.length === 0;
  return (
    <>
      <PageHeader title="Returns" subtitle="Check what came back, then release the deposit or raise a concern." />
      {none ? <EmptyState icon={<PackageCheck size={32} strokeWidth={1.5} />} title="Nothing to check" body="When warehouse staff scan a booking back in, it appears here." /> : (
        <>
          {section("Refund waiting", refundPending, "rp")}
          {section("Waiting for you", awaiting, "aw")}
          {section("Recently settled", settled, "st")}
        </>
      )}
      <DetailDrawer key={openId ?? "none"} bookingId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

// ───────────────────────── Detail ─────────────────────────

function DetailDrawer({ bookingId, onClose }: { bookingId: string | null; onClose: () => void }) {
  const [d, setD] = React.useState<Detail | null | undefined>(undefined);
  const load = React.useCallback(async () => { if (bookingId) setD(await loadReturnAction(bookingId).catch(() => null)); }, [bookingId]);
  React.useEffect(() => { void load(); }, [load]);
  return (
    <Drawer open={!!bookingId} onOpenChange={(o) => !o && onClose()} title={d ? `Return ${d.code}` : "Return"} description={d ? d.renterName : undefined}>
      {d === undefined ? <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-48" /></div>
        : d === null ? <p className="text-ink-2">We could not load that return. Close this and try again.</p>
        : <ReturnDetail d={d} reload={load} />}
    </Drawer>
  );
}

function ReturnDetail({ d, reload }: { d: Detail; reload: () => Promise<void> }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [builder, setBuilder] = React.useState(false);
  const damaged = d.lines.filter((l) => l.ret?.condition === "DAMAGED");
  const held = d.deposit?.heldPaise ?? 0;
  const refundPending = d.status === "INSPECTED" && !!d.deposit && d.deposit.status !== "HELD";

  async function act(fn: () => Promise<{ ok: boolean; message?: string }>, success: string) {
    setBusy(true);
    const r = await fn().catch(() => ({ ok: false, message: "That did not go through. Please try again." }));
    setBusy(false); setConfirm(false);
    if (!r.ok) toast.error(r.message ?? "That did not go through.");
    else toast.success(success);
    await reload(); router.refresh();
  }

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-4 text-sm">
        {d.returnAt && <div><dt className="text-xs text-ink-2">Was due</dt><dd>{IST.format(new Date(d.returnAt))}</dd></div>}
        <div><dt className="text-xs text-ink-2">Late fee owed</dt><dd className="tnum">{d.lateFeePaise > 0 ? <span className="text-coral">{formatInr(d.lateFeePaise)}</span> : "None"}</dd></div>
        {d.deposit && <div><dt className="text-xs text-ink-2">Deposit held</dt><dd><Odometer paise={held} /></dd></div>}
        {d.deposit && <div><dt className="text-xs text-ink-2">Deposit status</dt><dd><StatusPill status={d.deposit.status} /></dd></div>}
      </dl>
      {d.lateFeePaise > 0 && <p className="-mt-3 text-xs text-ink-2">Late fees are collected separately. They are never taken from the deposit.</p>}

      <ul className="space-y-6" aria-label="Items">
        {d.lines.map((l) => (
          <li key={l.lineId} className="space-y-3 rounded-card border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-medium">{l.name}</p><p className="font-mono text-xs text-ink-2">{l.serial}</p></div>
              <div className="flex items-center gap-2 text-xs text-ink-2">Pickup {l.pickup ? <StatusPill status={l.pickup.condition} /> : "–"} Return {l.ret ? <StatusPill status={l.ret.condition} /> : "–"}</div>
            </div>
            {l.ret?.missing.length ? <p role="status" className="text-sm text-coral">Reported missing: {l.ret.missing.join(", ")}</p> : null}
            {l.ret?.notes && <p className="rounded-control bg-sunken px-3 py-2 text-sm">{l.ret.notes}</p>}
            <BeforeAfter before={l.pickup?.photos ?? []} after={l.ret?.photos ?? []} />
          </li>
        ))}
      </ul>

      {d.concern && <ConcernSection d={d} busy={busy} onSettle={(finals) => act(() => settleConcernAction(d.id, finals), "Concern settled")} />}

      {refundPending && (
        <div role="status" className="rounded-card border border-amber p-4 text-sm"><p className="font-medium text-amber">Refund waiting</p><p className="mt-1 text-ink-2">The deduction is saved. The refund of {formatInr(d.deposit!.heldPaise - d.deposit!.deductedPaise - d.deposit!.refundedPaise)} has not gone through yet.</p>
          <Button variant="primary" className="mt-3" loading={busy} onClick={() => act(() => retryRefundAction(d.id), "Refund sent")}>Retry refund</Button></div>
      )}

      {d.status === "RETURNED_PENDING_INSPECTION" && !d.concern && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          {damaged.length > 0
            ? <Button variant="primary" onClick={() => setBuilder(true)}>Raise a concern</Button>
            : <Button variant="primary" onClick={() => setConfirm(true)}>Release deposit {formatInr(held)}</Button>}
        </div>
      )}
      {d.status === "RETURNED_PENDING_INSPECTION" && damaged.length === 0 && <p className="text-xs text-ink-2">Everything came back in good condition. Releasing sends the whole deposit back to {d.renterName}.</p>}

      <Modal open={confirm} onOpenChange={setConfirm} title="Release the deposit?" description={`${formatInr(held)} goes back to ${d.renterName}. This cannot be undone.`}>
        <div className="flex justify-end gap-2"><Button onClick={() => setConfirm(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => act(() => releaseDepositAction(d.id), "Deposit released and refunded")}>Release {formatInr(held)}</Button></div>
      </Modal>
      {builder && <ConcernBuilder d={d} damaged={damaged} onClose={() => setBuilder(false)} onRaised={async () => { setBuilder(false); toast.success("Concern raised. The creator can now respond."); await reload(); router.refresh(); }} />}
    </div>
  );
}

// ───────────────────────── Raising a concern ─────────────────────────

function ConcernBuilder({ d, damaged, onClose, onRaised }: { d: Detail; damaged: Detail["lines"]; onClose: () => void; onRaised: () => Promise<void> }) {
  const held = d.deposit?.heldPaise ?? 0;
  const [rows, setRows] = React.useState(() => damaged.map((l) => ({ itemId: l.itemId, name: l.name, description: l.ret?.notes ?? "", amount: "", evidence: [] as string[], photos: (l.ret?.photos ?? []) as Photo[] })));
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  // Any edit clears the last error, so a message never outlives the thing it was about.
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => { setError(undefined); setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x))); };
  const total = rows.reduce((s, r) => s + (parseRupeesToPaise(r.amount) ?? 0), 0);

  async function addEvidence(i: number, files: FileList | null) {
    if (!files?.length) return;
    for (const f of [...files]) {
      const body = new FormData(); body.set("bookingId", d.id); body.set("purpose", "EVIDENCE"); body.set("file", f);
      const res = await fetch("/api/uploads/condition-photo", { method: "POST", body }).catch(() => null);
      const j = res ? await res.json().catch(() => null) : null;
      if (!res?.ok || !j?.ok) { setError(j?.message ?? "That photo did not upload."); return; }
      setRows((r) => r.map((x, k) => (k === i ? { ...x, evidence: [...x.evidence, j.path], photos: [...x.photos, { path: j.path, url: URL.createObjectURL(f), shot: null }] } : x)));
    }
  }

  async function submit() {
    setError(undefined);
    const lines = rows.map((r) => ({ itemId: r.itemId, description: r.description, amountPaise: parseRupeesToPaise(r.amount) ?? 0, evidencePaths: r.evidence }));
    setBusy(true);
    const res = await raiseConcernAction(d.id, lines).catch(() => ({ ok: false as const, message: "That did not go through. Please try again." }));
    setBusy(false);
    if (!res.ok) return setError(res.message);
    await onRaised();
  }

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Raise a concern" description="List what you found, what it costs and the photos that show it. The creator sees this and can respond once.">
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {rows.map((r, i) => (
          <fieldset key={r.itemId} className="space-y-3 rounded-card border border-line p-3">
            <legend className="px-1 text-sm font-medium">Concern raised on {r.name}</legend>
            <Textarea label="What you found" rows={2} value={r.description} onChange={(e) => set(i, { description: e.target.value })} />
            <Input label="Amount to deduct (₹)" inputMode="decimal" value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} className="tnum" />
            <div>
              <p className="mb-1.5 text-xs font-medium text-ink-2">Evidence ({r.evidence.length} chosen)</p>
              <ul className="grid grid-cols-4 gap-2">
                {r.photos.map((p) => {
                  const on = r.evidence.includes(p.path);
                  return (
                    <li key={p.path}>
                      <button type="button" aria-pressed={on} aria-label={`${on ? "Remove" : "Use"} ${p.shot ?? "extra"} photo as evidence`} onClick={() => set(i, { evidence: on ? r.evidence.filter((x) => x !== p.path) : [...r.evidence, p.path] })}
                        className={cn("relative aspect-square w-full overflow-hidden rounded-control border-2", on ? "border-iris" : "border-line")}><Thumb photo={p} alt={`${p.shot ?? "Extra"} photo`} /></button>
                    </li>
                  );
                })}
              </ul>
              <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-control border border-line-strong px-3 text-sm font-medium hover:bg-elevated">Add more photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => void addEvidence(i, e.target.files)} /></label>
            </div>
          </fieldset>
        ))}
        <p className="flex justify-between text-sm" aria-live="polite"><span className="text-ink-2">Total to deduct</span><span className={cn("tnum font-semibold", total > held && "text-coral")}>{formatInr(total)} of {formatInr(held)} held</span></p>
        {error && <p role="alert" className="text-sm text-coral">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Raise concern</Button></div>
      </form>
    </Modal>
  );
}

// ───────────────────────── Responding and settling ─────────────────────────

function ConcernSection({ d, busy, onSettle }: { d: Detail; busy: boolean; onSettle: (finals: { itemId: string; amountPaise: number }[]) => void }) {
  const c = d.concern!;
  const held = d.deposit?.heldPaise ?? 0;
  const [amounts, setAmounts] = React.useState<Record<string, string>>(() => Object.fromEntries(c.lines.map((l) => [l.itemId, String(l.amountPaise / 100)])));
  const settled = c.status === "SETTLED";
  const finals = c.lines.map((l) => ({ itemId: l.itemId, amountPaise: settled ? (c.finalLines?.find((f) => f.itemId === l.itemId)?.amountPaise ?? 0) : (parseRupeesToPaise(amounts[l.itemId] ?? "") ?? 0) }));
  const deduct = finals.reduce((s, f) => s + f.amountPaise, 0);
  return (
    <section aria-labelledby="concern-h" className="space-y-4 rounded-card border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="concern-h" className="font-heading text-base font-semibold">Concern</h3><StatusPill status={settled ? "SETTLED" : c.status === "OPEN" ? "CONCERN_OPEN" : "RESPONDED"} /></div>
      <ul className="space-y-3">
        {c.lines.map((l) => {
          const name = d.lines.find((x) => x.itemId === l.itemId)?.name ?? "Item";
          return (
            <li key={l.itemId} className="space-y-2 text-sm">
              <p className="font-medium">Concern raised on {name}</p>
              <p className="text-ink-2">{l.description}</p>
              <ul className="grid grid-cols-4 gap-2">{l.evidence.map((p) => <li key={p.path} className="relative aspect-square overflow-hidden rounded-control border border-line"><Thumb photo={p} alt="Evidence photo" /></li>)}</ul>
              {settled ? <p className="tnum">Raised {formatInr(l.amountPaise)} · taken <b>{formatInr(finals.find((f) => f.itemId === l.itemId)!.amountPaise)}</b></p>
                : <Input label={`Amount to take (raised ${formatInr(l.amountPaise)})`} inputMode="decimal" value={amounts[l.itemId] ?? ""} onChange={(e) => setAmounts((a) => ({ ...a, [l.itemId]: e.target.value }))} className="tnum" />}
            </li>
          );
        })}
      </ul>
      {c.response ? (
        <div className="rounded-control bg-sunken p-3 text-sm"><p className="text-xs text-ink-2">{d.renterName} responded</p><p className="mt-1">{c.response.text}</p>
          {c.response.photos.length > 0 && <ul className="mt-2 grid grid-cols-4 gap-2">{c.response.photos.map((p) => <li key={p.path} className="relative aspect-square overflow-hidden rounded-control border border-line"><Thumb photo={p} alt="Photo from the creator" /></li>)}</ul>}</div>
      ) : !settled && <p className="text-sm text-ink-2">Waiting for {d.renterName} to respond. You can settle at any time.</p>}
      {!settled && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <p className="tnum text-sm text-ink-2" aria-live="polite">Take <b className="text-ink">{formatInr(deduct)}</b> · refund <b className="text-ink">{formatInr(Math.max(0, held - deduct))}</b></p>
          <Button variant="primary" loading={busy} disabled={deduct > held} onClick={() => onSettle(finals)}>Settle and refund</Button>
        </div>
      )}
    </section>
  );
}
