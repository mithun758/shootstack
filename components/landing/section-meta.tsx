"use client";
import { useIstClock } from "@/components/shell/meta-frame";

/** Small mono metadata in a section's corner: its number and name, and (on the first screen) the place and local time. */
export function SectionMeta({ n, total = 7, name, clock }: { n: number; total?: number; name: string; clock?: boolean }) {
  const time = useIstClock();
  const pad = (x: number) => String(x).padStart(2, "0");
  return (
    <p data-meta aria-hidden className="mono tnum pointer-events-none absolute right-5 top-5 z-[5] text-[10px] text-fg-muted md:right-8">
      {pad(n)} / {pad(total)} · {name}{clock && <span className="hidden md:inline">{` · BLR 12.97°N 77.59°E${time ? ` · IST ${time}` : ""}`}</span>}
    </p>
  );
}
