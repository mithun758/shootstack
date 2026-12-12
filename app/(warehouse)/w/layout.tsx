import { requireRole } from "@/lib/auth/guards";
import { LiveBaseline } from "@/components/shell/live-baseline";
import { WarehouseTabs } from "@/components/warehouse/tabs";

export const metadata = { title: "Warehouse · ShootStack" };

/** The mobile warehouse app: Tasks, Scan, Me. The role is checked here and again on every page that reads data. */
export default async function WarehouseApp({ children }: { children: React.ReactNode }) {
  await requireRole("WAREHOUSE");
  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col pb-24" data-warehouse-app>
      <LiveBaseline />
      <div className="flex-1 px-4 pt-5">{children}</div>
      <WarehouseTabs />
    </div>
  );
}
