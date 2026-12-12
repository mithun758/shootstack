import { getSession } from "@/lib/auth/session";
import { versionsOf } from "@/lib/services/live";
import { scope } from "@/lib/events";
import { LiveRefresh } from "./live-refresh";

/**
 * Live updates that cannot miss a change made while the page was still loading: the counters are read when the page is
 * rendered, so the first check in the browser compares against that moment and not against whenever it happened to run.
 */
export async function LiveBaseline() {
  const user = await getSession().catch(() => null);
  if (!user) return <LiveRefresh />;
  const scopes = [scope.user(user.id), ...(user.houseId ? [scope.house(user.houseId)] : []), ...(user.role === "HOUSE_ADMIN" ? [scope.admins] : [])];
  const initial = await versionsOf(scopes).catch(() => undefined);
  return <LiveRefresh initial={initial} />;
}
