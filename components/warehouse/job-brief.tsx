"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GearImage } from "@/components/ui/gear-image";
import { PillLink } from "@/components/ui/button";
import { HairList } from "@/components/ui/hair";
import { claimJobAction } from "@/app/(warehouse)/w/actions";
import type { JobBriefDto } from "@/lib/db/jobs";
import { IST } from "@/lib/domain/time";

/** Before scanning: which order, who for, what is in it and where it sits, and what each scan will do. */
export function JobBrief({ brief: b }: { brief: JobBriefDto }) {
  const router = useRouter();
  const when = b.pickupSlot ?? b.pickupAt;
  const canStart = b.status !== "WAITING" && b.status !== "DONE" && b.status !== "BLOCKED" && b.claim !== "OTHER";
  async function claim() { const r = await claimJobAction(b.id).catch(() => ({ ok: false as const, message: "We could not claim that." })); if (!r.ok) toast.error(r.message); else { toast.success("Claimed"); router.refresh(); } }
  return (
    <article data-job-brief={b.type}>
      <Link href="/w" className="mono text-fg-muted">← TASKS</Link>
      <p className="mono mt-5 text-accent">{b.typeLabel.toUpperCase()} JOB</p>
      <h1 className="display mt-1 text-[clamp(40px,14vw,64px)] leading-[0.92]" data-order-code>{b.code}</h1>
      <p className="mt-3 text-[19px] font-medium">{b.renter}</p>
      <p className="mono mt-1 text-fg-muted">KYC {b.kyc}{when ? ` · ${b.pickupSlot ? "SLOT" : "PICKUP"} ${IST.format(new Date(when)).toUpperCase()}` : ""}</p>
      <p className="mono mt-1 text-fg-muted">{b.pickupLocation.toUpperCase()}</p>

      {b.blocked && <p role="status" data-blocked className="mono mt-5 border-l-2 border-accent pl-3 text-accent">BLOCKED · {b.blocked.note.toUpperCase()} · WAITING FOR THE HOUSE</p>}
      {b.waiting && <p role="status" data-waiting className="mono mt-5 border-l-2 border-accent pl-3 text-accent">{b.waiting}</p>}

      <h2 className="mono mb-1 mt-8 text-fg-muted">ITEMS · {b.progress.done} / {b.progress.total}</h2>
      <HairList data-brief-lines>
        {b.lines.map((l) => (
          <li key={l.lineId} data-line={l.lineId} data-picked={l.picked || undefined} className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 border-b border-line py-3">
            <GearImage item={l} image={l.image} width={64} />
            <div className="min-w-0">
              <p className="text-[16px] font-medium leading-snug">{l.name}{l.picked && <span className="mono ml-2 text-ink">✓</span>}</p>
              <p className="mono mt-0.5 text-fg-muted">{l.bin ? `BIN ${l.bin}` : "NO BIN SET"}{l.components.length ? ` · ${l.components.length} PARTS` : ""}</p>
              {l.components.length > 0 && <p className="mt-1 text-[13px] text-ink-2">{l.components.join(", ")}</p>}
              {l.quirk && <p className="mono mt-1 text-accent" data-quirk>{l.quirk.toUpperCase()}</p>}
              {l.substitution && <p className="mono mt-1 text-accent" data-substitution>CHANGE {l.substitution.status === "APPROVED" ? "APPROVED · WAITING FOR THE CUSTOMER" : "WAITING FOR THE HOUSE"} · {l.substitution.toName.toUpperCase()}</p>}
            </div>
          </li>
        ))}
      </HairList>

      <h2 className="mono mb-1 mt-8 text-fg-muted">WHEN YOU SCAN</h2>
      <ol className="border-t border-line" data-when-you-scan>
        {b.whenYouScan.map((t, i) => <li key={i} className="grid grid-cols-[2rem_1fr] gap-x-2 border-b border-line py-3"><span className="mono text-fg-muted">{i + 1}</span><span className="text-[15px]">{t}</span></li>)}
      </ol>

      <div className="mt-8 flex flex-col gap-3">
        {b.claim === "NONE" && b.status === "OPEN" && <button type="button" onClick={claim} className="link-draw mono self-start text-ink">CLAIM THIS JOB</button>}
        {canStart ? <PillLink variant="primary" size="lg" href={b.scanHref} arrow={false}>Start scanning</PillLink> : <p className="mono text-fg-muted">{b.status === "DONE" ? "THIS JOB IS DONE" : b.claim === "OTHER" ? "A TEAMMATE HAS THIS JOB" : "SCANNING OPENS WHEN THE JOB IS READY"}</p>}
      </div>
    </article>
  );
}
