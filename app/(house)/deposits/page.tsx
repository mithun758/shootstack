import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { houseLedger } from "@/lib/db/deposits";
import { PageHeader } from "@/components/shell/house-shell";
import { HouseLedger } from "@/components/deposits/house-ledger";

export const metadata = { title: "Deposits · ShootStack" };

export default async function DepositsPage() {
  const user = await requireRole("HOUSE_ADMIN");
  const ledger = await houseLedger(requireHouseId(user));
  return (
    <>
      <PageHeader title="Deposits" subtitle="What you are holding for renters, and where each deposit stands." />
      <HouseLedger rows={ledger.rows} totals={ledger.totals} />
    </>
  );
}
