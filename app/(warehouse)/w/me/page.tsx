import { requireRole } from "@/lib/auth/guards";
import { historyToday } from "@/lib/db/jobs";
import { signOut } from "@/lib/actions/auth";
import { IST } from "@/lib/domain/time";

const t = (iso: string) => IST.format(new Date(iso)).replace(/^\d+ \w+ \d+, /, "").toUpperCase();

export default async function Me() {
  const user = await requireRole("WAREHOUSE");
  const done = await historyToday(user);
  return (
    <>
      <h1 className="display text-[44px] leading-[0.95]">Me.</h1>
      <h2 className="mono mb-2 mt-8 text-fg-muted">DONE TODAY · {done.length}</h2>
      {done.length === 0 ? <p className="mono border-t border-line pt-4 text-fg-muted">NO JOBS FINISHED YET</p> : (
        <ul className="border-t border-line" data-history>
          {done.map((j) => (
            <li key={j.id} className="border-b border-line">
              <details data-history-job={j.id}>
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3"><span className="min-w-0"><span className="mono block text-ink">{j.typeLabel.toUpperCase()} · {j.code}</span><span className="text-[14px] text-ink-2">{j.renter}</span></span><span className="mono tnum text-fg-muted">{t(j.doneAt)}</span></summary>
                <ol className="mb-3 border-l border-line pl-4">{j.timeline.map((e, i) => <li key={i} className="grid grid-cols-[4.5rem_1fr] gap-2 py-1.5 text-[14px]"><span className="mono tnum text-fg-muted">{t(e.at)}</span><span>{e.text}</span></li>)}</ol>
              </details>
            </li>
          ))}
        </ul>
      )}
      <form action={signOut} className="mt-10"><button className="link-draw mono min-h-11 text-ink">SIGN OUT</button></form>
    </>
  );
}
