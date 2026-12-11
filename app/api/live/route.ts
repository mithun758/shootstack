import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { channelsOf, versionsOf } from "@/lib/services/live";
import { scope } from "@/lib/events";

export const dynamic = "force-dynamic";

/**
 * "Has anything changed for me?" One small query on the caller's own counters. The scopes come from the session, never
 * from the request, so nobody can ask about someone else. The answer is numbers and opaque channel names: no data.
 */
export async function GET() {
  const user = await getSession();
  if (!user) return NextResponse.json({ ok: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const scopes = [scope.user(user.id), ...(user.houseId ? [scope.house(user.houseId)] : []), ...(user.role === "HOUSE_ADMIN" ? [scope.admins] : [])];
  const [v, channels] = [await versionsOf(scopes), channelsOf(scopes)];
  return NextResponse.json({ ok: true, v, channels }, { headers: { "Cache-Control": "no-store" } });
}
