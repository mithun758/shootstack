"use client";
import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { decideImageAction } from "@/app/(inventory)/actions";
import { cn } from "@/lib/utils";

export interface ReviewImage { id: string; src: string; full: string; width: number; height: number; source: string; author: string | null; licence: string | null; sourceUrl: string | null }
export interface ReviewGroup { modelKey: string; name: string; images: ReviewImage[] }

/** A grid of pending pictures by model. Arrow keys move, A approves, C approves as cover, R rejects. */
export function ReviewQueue({ groups, total }: { groups: ReviewGroup[]; total: number }) {
  const router = useRouter();
  const flat = React.useMemo(() => groups.flatMap((g) => g.images.map((i) => ({ ...i, group: g.name }))), [groups]);
  const [at, setAt] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => setAt((a) => Math.min(a, Math.max(0, flat.length - 1))), [flat.length]);

  const decide = React.useCallback(async (decision: "APPROVE" | "COVER" | "REJECT") => {
    const cur = flat[at]; if (!cur || busy) return;
    setBusy(true);
    const r = await decideImageAction(cur.id, decision).catch(() => ({ ok: false as const, message: "We could not save that. Try again." }));
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    toast.success(decision === "REJECT" ? "Rejected" : decision === "COVER" ? "Approved as the cover" : "Approved");
    router.refresh();
  }, [flat, at, busy, router]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "a") { e.preventDefault(); void decide("APPROVE"); }
      else if (k === "c") { e.preventDefault(); void decide("COVER"); }
      else if (k === "r") { e.preventDefault(); void decide("REJECT"); }
      else if (k === "arrowright" || k === "arrowdown") { e.preventDefault(); setAt((a) => Math.min(flat.length - 1, a + 1)); }
      else if (k === "arrowleft" || k === "arrowup") { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, flat.length]);

  if (total === 0) return <p className="mono border-t border-line pt-4 text-fg-muted" data-empty>NOTHING WAITING · EVERY PICTURE IS REVIEWED</p>;
  let n = -1;
  return (
    <div data-review-queue>
      <p className="mono mb-6 text-fg-muted" aria-live="polite">{total} WAITING · ← → MOVE · A APPROVE · C COVER · R REJECT</p>
      {groups.map((g) => (
        <section key={g.modelKey} className="mb-12" aria-label={g.name}>
          <h2 className="mono mb-3 border-b border-line pb-2 text-ink">{g.name}</h2>
          <ul className="grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {g.images.map((i) => {
              n += 1; const idx = n; const on = idx === at;
              return (
                <li key={i.id} data-pending={i.id} aria-current={on ? "true" : undefined} onClick={() => setAt(idx)} className={cn("min-w-0 border-t pt-3", on ? "border-accent" : "border-line")}>
                  <div className="relative flex aspect-[4/3] items-center justify-center border border-line bg-stage">
                    <Image src={i.src} alt={`Candidate for ${g.name}`} width={i.width} height={i.height} sizes="(min-width:1024px) 360px, 90vw" className="max-h-full max-w-full object-contain" />
                  </div>
                  <p className="mono mt-2 text-fg-muted">{i.licence} · {i.author} · {i.source}</p>
                  {i.sourceUrl && <a href={i.sourceUrl} target="_blank" rel="noopener noreferrer" className="link-draw mono mt-1 inline-block text-ink">SOURCE · CHECK THE LICENCE</a>}
                  <p className="mono mt-1 text-fg-muted">{i.width}×{i.height}</p>
                  <div className="mt-3 flex flex-wrap gap-4">
                    <button type="button" disabled={busy} onClick={() => { setAt(idx); void decideNow(i.id, "APPROVE"); }} className="link-draw mono text-ink">APPROVE</button>
                    <button type="button" disabled={busy} onClick={() => { setAt(idx); void decideNow(i.id, "COVER"); }} className="link-draw mono text-ink">SET AS COVER</button>
                    <button type="button" disabled={busy} onClick={() => { setAt(idx); void decideNow(i.id, "REJECT"); }} className="link-draw mono text-fg-muted">REJECT</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );

  async function decideNow(id: string, decision: "APPROVE" | "COVER" | "REJECT") {
    if (busy) return; setBusy(true);
    const r = await decideImageAction(id, decision).catch(() => ({ ok: false as const, message: "We could not save that. Try again." }));
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    toast.success(decision === "REJECT" ? "Rejected" : decision === "COVER" ? "Approved as the cover" : "Approved");
    router.refresh();
  }
}
