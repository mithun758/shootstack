import { Suspense } from "react";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { catalogueDtos } from "@/lib/db/catalogue-view";
import { BUCKETS, storage } from "@/lib/services/storage";
import { CatalogueClient } from "@/components/catalogue/catalogue-client";
import type { ItemDTO } from "@/components/catalogue/types";

export const metadata = { title: "Catalogue · ShootStack" };

export default async function CataloguePage() {
  const user = await requireRole("HOUSE_ADMIN");
  const dtos: ItemDTO[] = await catalogueDtos(requireHouseId(user));
  // Short-lived signed URLs from the private bucket. One batch call for the whole page.
  const photoUrls = await storage.signedUrls(BUCKETS.itemPhotos, dtos.flatMap((d) => d.photos)).catch(() => ({}));
  return <Suspense fallback={null}><CatalogueClient items={dtos} photoUrls={photoUrls} /></Suspense>;
}
