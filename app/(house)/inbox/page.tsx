import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { listInbox } from "@/lib/db/bookings";
import { InboxClient } from "@/components/inbox/inbox-client";

export const metadata = { title: "Inbox · ShootStack" };

export default async function InboxPage() {
  const user = await requireRole("HOUSE_ADMIN");
  const requests = await listInbox(requireHouseId(user));
  return (
    <InboxClient
      requests={requests.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), pickupAt: r.pickupAt.toISOString(), returnAt: r.returnAt.toISOString() }))}
    />
  );
}
