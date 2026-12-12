import { requireRole } from "@/lib/auth/guards";
import { warehouseDesk } from "@/lib/db/jobs";
import { Desk } from "@/components/warehouse/desk";
import { Screen } from "@/components/shell/screen";

export const metadata = { title: "Warehouse · ShootStack" };

export default async function WarehouseDeskPage() {
  const user = await requireRole("HOUSE_ADMIN");
  const d = await warehouseDesk(user);
  return (
    <Screen eyebrow="Warehouse" code="DESK" title="Warehouse desk" titleLines={["Warehouse", "desk."]} lede="Problems that block a job, and items the warehouse could not pick. Answer them so packing can carry on.">
      <Desk blocked={d.blocked} proposals={d.proposals} />
    </Screen>
  );
}
