"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { decideProposalAction, resolveProblemAction } from "@/app/(house)/warehouse-desk/actions";
import { formatInr } from "@/lib/domain/money";

interface Blocked { id: string; code: string; renter: string; text: string }
interface Proposal { id: string; status: string; code: string; renter: string; from: string; to: string; priceDiffPaise: number; depositDiffPaise: number }
const signed = (p: number) => `${p >= 0 ? "+" : "−"}${formatInr(Math.abs(p))}`;

export function Desk({ blocked, proposals }: { blocked: Blocked[]; proposals: Proposal[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  async function run(key: string, fn: () => Promise<{ ok: boolean; message?: string }>, ok: string) {
    setBusy(key); const r = await fn().catch(() => ({ ok: false, message: "We could not save that." })); setBusy(null);
    if (!r.ok) return toast.error(r.message); toast.success(ok); router.refresh();
  }
  return (
    <div className="space-y-12" data-desk>
      <section aria-label="Blocked jobs">
        <h2 className="mono mb-2 text-fg-muted">BLOCKED JOBS · {blocked.length}</h2>
        {blocked.length === 0 ? <p className="mono border-t border-line pt-3 text-fg-muted">NOTHING IS BLOCKED</p> : <ul className="border-t border-line">{blocked.map((b) => (
          <li key={b.id} data-blocked-job={b.id} className="border-b border-line py-4">
            <p className="mono text-ink">{b.code} · {b.renter.toUpperCase()}</p><p className="mt-1 text-[16px]">{b.text}</p>
            <div className="mt-3 flex flex-wrap items-end gap-3"><label className="mono flex-1 text-fg-muted">HOW IT WAS SORTED<input value={notes[b.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [b.id]: e.target.value }))} className="mt-1 block min-h-11 w-full min-w-[12rem] border-b border-line-strong bg-transparent text-ink outline-none" /></label>
              <Button variant="primary" loading={busy === b.id} onClick={() => run(b.id, () => resolveProblemAction(b.id, notes[b.id] ?? ""), "Job unblocked")}>Resolve and unblock</Button></div>
          </li>))}</ul>}
      </section>
      <section aria-label="Substitutions">
        <h2 className="mono mb-2 text-fg-muted">SUBSTITUTIONS · {proposals.length}</h2>
        {proposals.length === 0 ? <p className="mono border-t border-line pt-3 text-fg-muted">NO CHANGES WAITING</p> : <ul className="border-t border-line">{proposals.map((p) => (
          <li key={p.id} data-proposal={p.id} data-status={p.status} className="border-b border-line py-4">
            <p className="mono text-ink">{p.code} · {p.renter.toUpperCase()}</p>
            <p className="mt-1 text-[17px] font-medium">{p.from} → {p.to}</p>
            <p className="mono tnum mt-1 text-fg-muted">PRICE {signed(p.priceDiffPaise)} · DEPOSIT {signed(p.depositDiffPaise)}</p>
            {p.status === "PROPOSED" ? <div className="mt-3 flex gap-3"><Button variant="primary" loading={busy === p.id} onClick={() => run(p.id, () => decideProposalAction(p.id, "APPROVE"), "Approved. The customer is asked.")}>Approve</Button><Button onClick={() => run(p.id, () => decideProposalAction(p.id, "DECLINE"), "Declined")}>Decline</Button></div>
              : <p className="mono mt-2 text-accent">APPROVED · WAITING FOR THE CUSTOMER</p>}
          </li>))}</ul>}
      </section>
    </div>
  );
}
