import { Odometer } from "./odometer";
import { cn } from "@/lib/utils";

/**
 * A huge figure in display weight, with a small mono unit on its baseline: "₹48,600  INR · 3 DAYS".
 * Pass paise for money (rolls per digit) or text for anything else.
 */
export function Figure({ paise, text, unit, className, unitClassName }: { paise?: number; text?: string; unit?: string; className?: string; unitClassName?: string }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className={cn("display fig text-[clamp(56px,9vw,132px)]", className)}>
        {paise !== undefined ? <Odometer paise={paise} className="items-baseline" /> : <span aria-label={text}>{text}</span>}
      </span>
      {unit && <span className={cn("mono text-fg-muted", unitClassName)}>{unit}</span>}
    </span>
  );
}
