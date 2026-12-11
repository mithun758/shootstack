import { formatInr } from "@/lib/domain/money";

/**
 * One hairline bar split into what goes back (ink) and what was deducted (accent), each labelled in mono beneath it.
 * Colour is never alone: every segment has its word and its amount.
 */
export function SplitBar({ releasedPaise, deductedPaise, heldPaise }: { releasedPaise: number; deductedPaise: number; heldPaise?: number }) {
  const total = releasedPaise + deductedPaise + (heldPaise ?? 0);
  const pct = (n: number) => (total ? (n / total) * 100 : 0);
  return (
    <figure aria-label={`Deposit: ${formatInr(releasedPaise)} released, ${formatInr(deductedPaise)} deducted${heldPaise ? `, ${formatInr(heldPaise)} still held` : ""}`}>
      <div className="flex h-3 w-full overflow-hidden border border-ink" aria-hidden>
        <span className="block h-full bg-ink" style={{ width: `${pct(releasedPaise)}%` }} />
        <span className="block h-full bg-accent" style={{ width: `${pct(deductedPaise)}%` }} />
        {!!heldPaise && <span className="block h-full" style={{ width: `${pct(heldPaise)}%`, backgroundImage: "repeating-linear-gradient(135deg, var(--ink) 0 1px, transparent 1px 5px)" }} />}
      </div>
      <figcaption className="mono tnum mt-3 flex flex-wrap gap-x-8 gap-y-1">
        <span className="text-ink">● Released {formatInr(releasedPaise)}</span>
        <span className="text-accent">● Deducted {formatInr(deductedPaise)}</span>
        {!!heldPaise && <span className="text-fg-muted">○ Held {formatInr(heldPaise)}</span>}
      </figcaption>
    </figure>
  );
}
