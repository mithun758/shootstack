import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { listReturns } from "@/lib/db/inspections";
import { ReturnsClient } from "@/components/inspections/returns-client";

export const metadata = { title: "Returns · ShootStack" };

export default async function ReturnsPage() {
  const user = await requireRole("HOUSE_ADMIN");
  const r = await listReturns(requireHouseId(user));
  return <ReturnsClient awaiting={r.awaiting} refundPending={r.refundPending} settled={r.settled} />;
}
