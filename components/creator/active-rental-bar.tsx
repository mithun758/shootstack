import { activeRental } from "@/lib/db/tracker";
import { resolveGear } from "@/lib/db/gear-images";
import { RentalStrip } from "./rental-strip";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";

/** Streams in after the page, so looking up the active rental never delays what the person came to see. */
export async function ActiveRentalBar({ creatorId }: { creatorId: string }) {
  const r = await activeRental(creatorId);
  if (!r?.returnAt) return null;
  const imgs = await resolveGear(r.items.map((l) => ({ id: l.itemId, name: l.item.name, category: l.item.category, modelKey: l.item.modelKey })));
  const type = r.brief ? SHOOT_TYPE_LABEL[r.brief.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? r.brief.shootType : "Your";
  const perDay = r.items.reduce((t, l) => t + l.dayRatePaise, 0);
  return (
    <RentalStrip
      bookingId={r.id} returnAt={r.returnAt.toISOString()} href={r.briefId ? `/shoots/${r.briefId}` : "/shoots"}
      title={`${type} shoot · ${r.items.length} ${r.items.length === 1 ? "item" : "items"}`}
      depositPaise={r.deposit ? r.deposit.heldPaise - r.deposit.deductedPaise : 0} lateFeePaise={r.lateFeePaise}
      lateRatePaise={Math.round((perDay * r.house.lateFeePerDayPct) / 100)}
      lines={r.items.map((l) => ({ itemId: l.itemId, name: l.item.name, category: l.item.category, image: imgs[l.itemId]?.cover ?? null }))}
    />
  );
}
