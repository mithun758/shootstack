import { requireRole } from "@/lib/auth/guards";
import { houseOptionsForKit, listKitQueue } from "@/lib/db/bookings";
import { BUCKETS, storage } from "@/lib/services/storage";
import { KitQueue } from "@/components/ops/kit-queue";

export const metadata = { title: "Kit queue · ShootStack" };

export default async function KitQueuePage() {
  await requireRole("OPS");
  const briefs = await listKitQueue();
  const types = [...new Set(briefs.map((b) => b.shootType))];
  const [options, urls] = await Promise.all([
    Promise.all(types.map(async (t) => [t, await houseOptionsForKit(t)] as const)),
    storage.signedUrls(BUCKETS.briefs, briefs.flatMap((b) => (b.filePath ? [b.filePath] : []))).catch(() => ({}) as Record<string, string>),
  ]);
  const byType = Object.fromEntries(options);
  return (
    <>
      <div className="mb-6"><h1 className="text-2xl md:text-3xl">Kit queue</h1><p className="mt-1 text-ink-2">Briefs waiting for a kit. Start from the template, adjust, and send.</p></div>
      <KitQueue briefs={briefs.map((b) => ({ id: b.id, shootType: b.shootType, notes: b.notes, createdAt: b.createdAt.toISOString(), creatorName: b.creator.name, handle: b.creator.socialHandle, fileUrl: b.filePath ? urls[b.filePath] ?? null : null, houses: byType[b.shootType] ?? [] }))} />
    </>
  );
}
