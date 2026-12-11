import { Suspense } from "react";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { listItems } from "@/lib/db/catalogue";
import { BUCKETS, storage } from "@/lib/services/storage";
import { CatalogueClient } from "@/components/catalogue/catalogue-client";
import type { ItemDTO } from "@/components/catalogue/types";

export const metadata = { title: "Catalogue · ShootStack" };

export default async function CataloguePage() {
  const user = await requireRole("HOUSE_ADMIN");
  const items = await listItems(requireHouseId(user));
  const dtos: ItemDTO[] = items.map((i) => ({
    id: i.id, name: i.name, category: i.category, serial: i.serial,
    valuePaise: i.valueInrPaise, dayRatePaise: i.dayRateInrPaise,
    depositType: i.depositRuleType, depositAmount: i.depositRuleAmount,
    components: i.components, photos: i.photos, status: i.status,
  }));
  // Short-lived signed URLs from the private bucket. One batch call for the whole page.
  const photoUrls = await storage.signedUrls(BUCKETS.itemPhotos, dtos.flatMap((d) => d.photos)).catch(() => ({}));
  return <Suspense fallback={null}><CatalogueClient items={dtos} photoUrls={photoUrls} /></Suspense>;
}
