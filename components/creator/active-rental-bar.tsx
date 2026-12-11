import { activeRental } from "@/lib/db/tracker";
import { NowShootingBar } from "@/components/ui/booking";
import { rentalBarState } from "@/lib/domain/tracker";
import { relativeWithClock } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";

/** Streams in after the page, so looking up the active rental never delays what the person came to see. */
export async function ActiveRentalBar({ creatorId }: { creatorId: string }) {
  const r = await activeRental(creatorId);
  if (!r?.returnAt) return null;
  const now = new Date();
  const state = rentalBarState(now, r.returnAt);
  const type = r.brief ? SHOOT_TYPE_LABEL[r.brief.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? r.brief.shootType : "Your";
  return (
    <NowShootingBar
      title={`${type} shoot · ${r._count.items} ${r._count.items === 1 ? "item" : "items"}`} status={state} dueLabel={relativeWithClock(r.returnAt, now)}
      depositPaise={r.deposit ? r.deposit.heldPaise - r.deposit.deductedPaise : 0} href={r.briefId ? `/shoots/${r.briefId}` : "/shoots"}
      note={state === "overdue" && r.lateFeePaise > 0 ? `Late fee ${formatInr(r.lateFeePaise)}` : undefined}
    />
  );
}
