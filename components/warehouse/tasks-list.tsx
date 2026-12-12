"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GearImage } from "@/components/ui/gear-image";
import { claimJobAction } from "@/app/(warehouse)/w/actions";
import { SECTION_ORDER, type Section } from "@/lib/domain/jobs";
import type { JobCard } from "@/lib/db/jobs";
import { IST } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

const TITLE: Record<Section, string> = { NOW: "NOW", NEXT: "NEXT", LATER: "LATER", DONE: "DONE TODAY" };
const time = (iso: string) => IST.format(new Date(iso)).replace(/^\d+ \w+ \d+, /, "").toUpperCase();

/** Jobs in four collapsible sections. A new job slides in with an accent rule and one pulse. Swipe a row right to claim it. */
export function TasksList({ jobs }: { jobs: JobCard[] }) {
  const router = useRouter();
  const seen = React.useRef<Set<string> | null>(null);
  const [fresh, setFresh] = React.useState<Set<string>>(new Set());
  const [closed, setClosed] = React.useState<Set<Section>>(new Set(["DONE"]));

  React.useEffect(() => {
    const ids = new Set(jobs.map((j) => j.id));
    if (seen.current) {
      const added = jobs.filter((j) => !seen.current!.has(j.id)).map((j) => j.id);
      if (added.length) { setFresh(new Set(added)); if ("vibrate" in navigator) navigator.vibrate(30); setTimeout(() => setFresh(new Set()), 6000); }
    }
    seen.current = ids;
  }, [jobs]);

  async function claim(id: string) {
    const r = await claimJobAction(id).catch(() => ({ ok: false as const, message: "We could not claim that. Try again." }));
    if (!r.ok) return toast.error(r.message);
    toast.success("Claimed"); router.refresh();
  }

  return (
    <div className="mt-6 space-y-8" data-tasks>
      {SECTION_ORDER.map((s) => {
        const rows = jobs.filter((j) => j.section === s);
        const open = !closed.has(s);
        return (
          <section key={s} aria-label={TITLE[s]} data-section={s}>
            <button type="button" aria-expanded={open} onClick={() => setClosed((c) => { const n = new Set(c); if (n.has(s)) n.delete(s); else n.add(s); return n; })}
              className="mono flex min-h-11 w-full items-center justify-between border-b border-line text-left text-ink">
              <span className={s === "NOW" ? "text-accent" : undefined}>{TITLE[s]}</span><span className="tnum text-fg-muted">{rows.length} {open ? "−" : "+"}</span>
            </button>
            {open && (rows.length === 0 ? <p className="mono py-4 text-fg-muted">NOTHING HERE</p> : <ul>{rows.map((j) => <Row key={j.id} job={j} fresh={fresh.has(j.id)} onClaim={claim} />)}</ul>)}
          </section>
        );
      })}
    </div>
  );
}

function Row({ job, fresh, onClaim }: { job: JobCard; fresh: boolean; onClaim: (id: string) => void }) {
  const [dx, setDx] = React.useState(0);
  const start = React.useRef<number | null>(null);
  const claimable = job.claim === "NONE" && job.status === "OPEN";
  const pct = job.progress ? Math.round((job.progress.done / Math.max(1, job.progress.total)) * 100) : 0;
  const state = job.claim === "MINE" ? "CLAIMED BY YOU" : job.claim === "OTHER" ? "CLAIMED" : job.status === "WAITING" ? "WAITING" : job.status === "BLOCKED" ? "BLOCKED" : job.status === "DONE" ? "DONE" : "UNCLAIMED";
  return (
    <li data-job={job.id} data-type={job.type} data-new={fresh || undefined} className={cn("relative border-b border-line", fresh && "ss-job-in border-l-2 border-l-accent pl-3")}
      onPointerDown={(e) => { if (claimable) start.current = e.clientX; }}
      onPointerMove={(e) => { if (start.current !== null) setDx(Math.max(0, Math.min(140, e.clientX - start.current))); }}
      onPointerUp={() => { if (dx > 90 && claimable) onClaim(job.id); start.current = null; setDx(0); }} onPointerCancel={() => { start.current = null; setDx(0); }}>
      {dx > 0 && <span aria-hidden className="mono absolute inset-y-0 left-0 flex items-center text-accent">CLAIM →</span>}
      <div style={{ transform: `translateX(${dx}px)` }} className="transition-transform duration-[var(--t-fast)]">
        <Link href={job.href} className="block py-4">
          <div className="mono flex items-baseline justify-between gap-3"><span className="text-ink">{job.typeLabel.toUpperCase()} · {job.code}</span><span className="tnum text-fg-muted">{time(job.dueAt)}</span></div>
          <p className="mt-1 text-[17px] font-medium">{job.renter}</p>
          <div className="mt-2 flex items-center gap-2">
            {job.thumbs.map((t, i) => <GearImage key={i} item={t} image={t.image} width={44} />)}
            {job.more > 0 && <span className="mono text-fg-muted">+{job.more}</span>}
          </div>
          {job.waiting && <p className="mono mt-2 text-accent" data-waiting>{job.waiting}</p>}
          {job.progress && (
            <div className="mt-3" data-progress>
              <div className="h-px w-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={job.progress.total} aria-valuenow={job.progress.done} aria-label="Progress"><div className="h-px bg-ink transition-[width] duration-[var(--t-slow)]" style={{ width: `${pct}%`, height: 2, marginTop: -0.5 }} /></div>
              <p className="mono tnum mt-1 text-fg-muted">{job.progress.done} / {job.progress.total} {job.type === "PICK" ? "SCANNED" : job.type === "HANDOVER" ? "HANDED OVER" : "BACK"}</p>
            </div>
          )}
          <p className="mono mt-2 text-fg-muted" data-claim>{state}</p>
        </Link>
        {claimable && <button type="button" onClick={() => onClaim(job.id)} className="link-draw mono mb-3 text-ink">CLAIM</button>}
      </div>
    </li>
  );
}
