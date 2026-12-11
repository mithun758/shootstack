"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/data";
import { Modal } from "@/components/ui/overlays";
import { ageInYears } from "@/lib/domain/age";
import { IST, relativeWithClock } from "@/lib/domain/time";
import { maskPhone } from "@/lib/validation/creator";
import { decideKycAction } from "@/app/(ops)/actions";

export interface KycRow { userId: string; name: string; handle: string; phone: string; dob: string; createdAt: string; idUrl: string | null; idIsPdf: boolean }

export function KycQueue({ rows }: { rows: KycRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<KycRow | null>(null);

  async function decide(row: KycRow, decision: "ACTIVE" | "REJECTED") {
    setBusy(row.userId);
    const r = await decideKycAction(row.userId, decision).catch(() => ({ ok: false as const, message: "We could not save that. Try again." }));
    setBusy(null); setConfirm(null);
    if (!r.ok) return toast.error(r.message);
    toast.success(decision === "ACTIVE" ? `${row.name} can now book` : `${row.name} was not verified`);
    router.refresh();
  }

  if (rows.length === 0) return <EmptyState icon={<ShieldCheck size={32} strokeWidth={1.5} />} title="All caught up" body="New sign-ups will appear here." />;
  return (
    <>
      <ul className="grid gap-3">
        {rows.map((r) => (
          <li key={r.userId} className="rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-heading text-base font-semibold">{r.name}</p>
                <p className="text-sm text-ink-2">{r.handle} · <span className="font-mono">{maskPhone(r.phone)}</span></p>
                <p className="mt-1 text-xs text-ink-2">Born {IST.format(new Date(r.dob)).split(",")[0]} · {ageInYears(new Date(r.dob))} years old · signed up {relativeWithClock(new Date(r.createdAt))}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {r.idUrl ? <a href={r.idUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-3 text-sm font-medium hover:bg-elevated"><ExternalLink size={16} strokeWidth={1.5} aria-hidden />View ID{r.idIsPdf ? " (PDF)" : ""}<span className="sr-only"> for {r.name}, opens in a new tab</span></a> : <span className="text-sm text-ink-2">No ID on file</span>}
                <Button variant="danger" disabled={busy === r.userId} onClick={() => setConfirm(r)} aria-label={`Reject ${r.name}`}>Reject</Button>
                <Button loading={busy === r.userId} onClick={() => decide(r, "ACTIVE")} aria-label={`Activate ${r.name}`}>Activate</Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <Modal open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} title="Reject this account?" description={confirm ? `${confirm.name} will not be able to book. They can contact us to sort it out.` : undefined}>
        <div className="flex justify-end gap-2"><Button onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger" loading={busy === confirm?.userId} onClick={() => confirm && decide(confirm, "REJECTED")}>Reject account</Button></div>
      </Modal>
    </>
  );
}
