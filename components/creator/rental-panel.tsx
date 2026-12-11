"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DepositRing } from "@/components/ui/booking";
import { Textarea } from "@/components/ui/inputs";
import { StatusPill } from "@/components/ui/status-pill";
import { DepositReleased } from "@/components/moments/deposit-released";
import { BeforeAfter, Thumb, type Photo } from "@/components/inspections/photos";
import { formatInr } from "@/lib/domain/money";
import { IST, relativeWithClock } from "@/lib/domain/time";
import { respondToConcernAction } from "@/app/(creator)/shoots/[id]/concern-actions";

export interface ConcernDTO {
  status: "OPEN" | "CREATOR_RESPONDED" | "SETTLED";
  lines: { itemId: string; name: string; description: string; amountPaise: number; before: Photo[]; after: Photo[]; evidence: Photo[] }[];
  response: { text: string; photos: Photo[] } | null;
  finalLines: { itemId: string; amountPaise: number }[] | null;
}
export interface RentalDTO {
  status: string; houseName: string; returnAt: string | null; overdue: boolean; lateFeePaise: number;
  deposit: { heldPaise: number; deductedPaise: number; refundedPaise: number; status: string } | null;
  concern: ConcernDTO | null;
}

/** Everything after pickup: out on a shoot, the return and inspection, the concern if there is one, and where the deposit ended up. */
export function RentalPanel({ bookingId, r }: { bookingId: string; r: RentalDTO }) {
  const d = r.deposit;
  const settled = r.status === "SETTLED" && !!d;
  const title = r.status === "PICKED_UP" ? "Out on your shoot" : settled ? "All settled" : "Back with the house";
  const ring = d && (settled
    ? <DepositRing size={96} tone="mint" heldPaise={d.refundedPaise} deductedPaise={d.deductedPaise} totalPaise={d.heldPaise} caption="returned" />
    : <DepositRing size={96} tone="amber" heldPaise={d.heldPaise - d.deductedPaise} deductedPaise={d.deductedPaise} totalPaise={d.heldPaise} caption="held" />);
  return (
    <section aria-labelledby="rental-h" className="space-y-5 rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="rental-h" className="font-heading text-lg font-semibold">{title}</h2><StatusPill status={r.status === "PICKED_UP" ? (r.overdue ? "OVERDUE" : "OUT") : settled ? "SETTLED" : "INSPECTING"} /></div>

      {r.status === "PICKED_UP" && r.returnAt && (
        <p role="status" className={r.overdue ? "flex items-start gap-2 text-coral" : "text-ink-2"}>
          {r.overdue && <AlertTriangle size={18} strokeWidth={1.5} aria-hidden className="mt-0.5 shrink-0" />}
          <span>{r.overdue ? `This booking is past its return time (${IST.format(new Date(r.returnAt))}). Please bring the gear back to ${r.houseName} as soon as you can.${r.lateFeePaise > 0 ? ` Late fee so far: ${formatInr(r.lateFeePaise)}.` : ""}` : `Return to ${r.houseName} by ${relativeWithClock(new Date(r.returnAt))}.`}</span>
        </p>
      )}
      {(r.status === "RETURNED_PENDING_INSPECTION" || r.status === "INSPECTED") && <p className="text-ink-2">{r.concern ? "The house has raised a concern. Details are below." : `${r.houseName} is checking your gear. Your deposit comes back as soon as that is done.`}</p>}
      {settled && d && <p className="text-ink-2" role="status">{d.deductedPaise === 0 ? `Your full deposit of ${formatInr(d.refundedPaise)} has been returned.` : d.deductedPaise >= d.heldPaise ? `The deposit was used for the agreed concern. Nothing remains to return.` : `${formatInr(d.refundedPaise)} of your ${formatInr(d.heldPaise)} deposit has been returned. ${formatInr(d.deductedPaise)} was kept for the agreed concern.`}</p>}
      {r.lateFeePaise > 0 && r.status !== "PICKED_UP" && <p className="text-sm text-ink-2">Late fee for this booking: <span className="tnum font-medium text-ink">{formatInr(r.lateFeePaise)}</span>. The house will be in touch about it. It is not taken from your deposit.</p>}

      {settled && d
        ? <div className="rounded-card border border-line p-4"><DepositReleased bookingId={bookingId} heldPaise={d.heldPaise} deductedPaise={d.deductedPaise} refundedPaise={d.refundedPaise}
            deductions={(r.concern?.finalLines ?? []).filter((f) => f.amountPaise > 0).map((f) => { const l = r.concern!.lines.find((x) => x.itemId === f.itemId); return { name: l?.name ?? "Item", description: l?.description ?? "", amountPaise: f.amountPaise }; })} /></div>
        : d && <div className="flex items-center gap-4 rounded-card border border-line p-3">{ring}<div className="text-sm"><p className="font-medium">Deposit held safely</p><p className="tnum text-ink-2">{formatInr(d.heldPaise)} paid{d.deductedPaise > 0 ? ` · ${formatInr(d.deductedPaise)} deducted` : ""}{d.refundedPaise > 0 ? ` · ${formatInr(d.refundedPaise)} returned` : ""}</p></div></div>}

      {r.concern && <Concern bookingId={bookingId} c={r.concern} />}
    </section>
  );
}

function Concern({ bookingId, c }: { bookingId: string; c: ConcernDTO }) {
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [photos, setPhotos] = React.useState<Photo[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const settled = c.status === "SETTLED";

  async function add(files: FileList | null) {
    if (!files?.length) return;
    for (const f of [...files].slice(0, 4 - photos.length)) {
      const body = new FormData(); body.set("bookingId", bookingId); body.set("purpose", "RESPONSE"); body.set("file", f);
      const res = await fetch("/api/uploads/condition-photo", { method: "POST", body }).catch(() => null);
      const j = res ? await res.json().catch(() => null) : null;
      if (!res?.ok || !j?.ok) return setError(j?.message ?? "That photo did not upload.");
      setPhotos((p) => [...p, { path: j.path, url: URL.createObjectURL(f), shot: null }]);
    }
  }
  async function send() {
    setBusy(true); setError(undefined);
    const r = await respondToConcernAction(bookingId, { text, photoPaths: photos.map((p) => p.path) }).catch(() => ({ ok: false as const, message: "That did not go through. Please try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    toast.success("Response sent. The house will see it."); router.refresh();
  }

  return (
    <div className="space-y-5 border-t border-line pt-5" aria-labelledby="concern-h">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="concern-h" className="font-heading text-base font-semibold">Concern from the house</h3><StatusPill status={settled ? "SETTLED" : c.status === "OPEN" ? "CONCERN_OPEN" : "RESPONDED"} /></div>
      <ul className="space-y-5">
        {c.lines.map((l) => {
          const final = c.finalLines?.find((f) => f.itemId === l.itemId);
          return (
            <li key={l.itemId} className="space-y-3 rounded-card border border-line p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="font-medium">Concern raised on {l.name}</p><p className="tnum text-sm">{settled && final ? <>Raised {formatInr(l.amountPaise)} · <b>{formatInr(final.amountPaise)} taken</b></> : <b>{formatInr(l.amountPaise)}</b>}</p></div>
              <p className="text-sm text-ink-2">{l.description}</p>
              <details className="group"><summary className="min-h-11 cursor-pointer text-sm font-medium text-iris-text">Compare before and after</summary><div className="mt-3"><BeforeAfter before={l.before} after={l.after} /></div></details>
              {l.evidence.length > 0 && <div><p className="mb-1.5 text-xs font-medium text-ink-2">Evidence</p><ul className="grid grid-cols-4 gap-2">{l.evidence.map((p) => <li key={p.path} className="relative aspect-square overflow-hidden rounded-control border border-line"><Thumb photo={p} alt="Evidence photo" /></li>)}</ul></div>}
            </li>
          );
        })}
      </ul>

      {c.response && <div className="rounded-control bg-sunken p-3 text-sm"><p className="text-xs text-ink-2">Your response</p><p className="mt-1">{c.response.text}</p>{c.response.photos.length > 0 && <ul className="mt-2 grid grid-cols-4 gap-2">{c.response.photos.map((p) => <li key={p.path} className="relative aspect-square overflow-hidden rounded-control border border-line"><Thumb photo={p} alt="Your photo" /></li>)}</ul>}</div>}
      {c.status === "CREATOR_RESPONDED" && <p className="text-sm text-ink-2" role="status">Thank you. The house will review your response and settle.</p>}

      {c.status === "OPEN" && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <p className="text-sm text-ink-2">You can respond once, with your side and up to four photos.</p>
          <Textarea label="Your response" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          {photos.length > 0 && <ul className="grid grid-cols-4 gap-2">{photos.map((p) => <li key={p.path} className="relative aspect-square overflow-hidden rounded-control border border-line"><Thumb photo={p} alt="Photo to send" /></li>)}</ul>}
          {photos.length < 4 && <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line-strong px-3 text-sm font-medium hover:bg-elevated"><ImagePlus size={16} strokeWidth={1.5} aria-hidden />Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => void add(e.target.files)} /></label>}
          {error && <p role="alert" className="text-sm text-coral">{error}</p>}
          <div className="flex justify-end"><Button type="submit" variant="primary" loading={busy} disabled={text.trim().length < 5}>Send response</Button></div>
        </form>
      )}
    </div>
  );
}
