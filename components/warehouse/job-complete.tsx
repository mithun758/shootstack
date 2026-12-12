import Link from "next/link";
import { PillLink } from "@/components/ui/button";
import { HairList } from "@/components/ui/hair";
import type { JobSummaryDto } from "@/lib/db/jobs";
import { IST } from "@/lib/domain/time";

const t = (iso: string) => IST.format(new Date(iso)).replace(/^\d+ \w+ \d+, /, "").toUpperCase();

/** What was done: every scan with its time, anything that went wrong, who was told, and what is next. */
export function JobComplete({ summary: s }: { summary: JobSummaryDto }) {
  return (
    <article data-job-complete>
      <p className="mono text-accent">{s.typeLabel.toUpperCase()} · DONE</p>
      <h1 className="display mt-1 text-[clamp(40px,14vw,64px)] leading-[0.92]">{s.code}</h1>
      <p className="mt-3 text-[19px] font-medium">{s.renter}</p>
      <h2 className="mono mb-1 mt-8 text-fg-muted">SCANNED · {s.scans.length}</h2>
      <HairList>{s.scans.map((x, i) => <li key={i} className="flex items-baseline justify-between gap-3 border-b border-line py-3"><span className="min-w-0 truncate">{x.name}{x.bin ? <span className="mono ml-2 text-fg-muted">BIN {x.bin}</span> : null}</span><span className="mono tnum text-fg-muted">{t(x.at)}</span></li>)}</HairList>
      <h2 className="mono mb-1 mt-8 text-fg-muted">EXCEPTIONS · {s.exceptions.length}</h2>
      {s.exceptions.length ? <HairList>{s.exceptions.map((x, i) => <li key={i} className="border-b border-line py-3 text-[15px]">{x.text}<span className="mono ml-2 text-fg-muted">{t(x.at)}</span></li>)}</HairList> : <p className="mono border-t border-line pt-3 text-fg-muted">NONE</p>}
      <p className="mono mt-6 text-fg-muted">PHOTOS TAKEN · {s.photos}</p>
      <p className="mono mt-1 text-ink" data-notified>{s.notifiedAt ? `CUSTOMER NOTIFIED AT ${t(s.notifiedAt)}` : "CUSTOMER NOT NOTIFIED YET"}</p>
      <div className="mt-8 flex flex-col gap-3">
        {s.next ? <>
          <p className="mono text-fg-muted">NEXT · {s.next.typeLabel.toUpperCase()} · {s.next.code} · {s.next.renter.toUpperCase()}</p>
          <PillLink variant="primary" size="lg" href={`/w/jobs/${s.next.id}`} arrow={false}>Start next</PillLink>
        </> : <p className="mono text-fg-muted">NOTHING ELSE WAITING</p>}
        <Link href="/w" className="link-draw mono self-start text-ink">BACK TO TASKS</Link>
      </div>
    </article>
  );
}
