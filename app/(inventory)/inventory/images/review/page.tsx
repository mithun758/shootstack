import { requireRole } from "@/lib/auth/guards";
import { listPending } from "@/lib/db/gear-images";
import { modelByKey } from "@/lib/gear-catalogue";
import { imageFiles, toResolved, type ImageRow } from "@/lib/gear-image";
import { Screen } from "@/components/shell/screen";
import { ReviewQueue, type ReviewGroup } from "@/components/inventory/review-queue";

export const metadata = { title: "Review images · ShootStack" };

export default async function ReviewPage() {
  await requireRole("INVENTORY", "HOUSE_ADMIN"); // checked here too: a layout's 404 alone does not stop this page reading data
  const groups = await listPending();
  const data: ReviewGroup[] = groups.map((g) => {
    const model = modelByKey(g.modelKey);
    return {
      modelKey: g.modelKey, name: model?.name ?? g.modelKey,
      images: g.images.map((r) => { const x = toResolved(r as ImageRow, model?.name ?? g.modelKey); return { id: r.id, src: x.src.w640, width: r.width, height: r.height, source: r.source, author: r.author, licence: r.licence, sourceUrl: r.sourceUrl, full: x.src.w1600 }; }),
    };
  });
  const total = data.reduce((n, g) => n + g.images.length, 0);
  void imageFiles;
  return (
    <Screen eyebrow="Inventory" code="IMAGE REVIEW" title="Review images" titleLines={["Check the", "pictures."]} lede="Only approved pictures reach customers. Check that each shows this model, and that the licence and author are right.">
      <ReviewQueue groups={data} total={total} />
    </Screen>
  );
}
