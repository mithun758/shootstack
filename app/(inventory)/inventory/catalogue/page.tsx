import { Suspense } from "react";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { catalogueDtos } from "@/lib/db/catalogue-view";
import { BUCKETS, storage } from "@/lib/services/storage";
import { CatalogueClient } from "@/components/catalogue/catalogue-client";

export const metadata = { title: "Inventory · ShootStack" };

/** The same catalogue the house admin sees, for inventory staff: add items, add and replace pictures. */
export default async function InventoryCataloguePage() {
  const user = await requireRole("INVENTORY", "HOUSE_ADMIN");
  const dtos = await catalogueDtos(requireHouseId(user));
  const photoUrls = await storage.signedUrls(BUCKETS.itemPhotos, dtos.flatMap((d) => d.photos)).catch(() => ({}));
  return <Suspense fallback={null}><CatalogueClient items={dtos} photoUrls={photoUrls} canCheckLicence={user.role === "HOUSE_ADMIN"} /></Suspense>;
}
