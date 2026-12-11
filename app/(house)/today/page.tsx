import { Suspense } from "react";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { todayBoard } from "@/lib/db/today";
import { TodayBoard } from "@/components/today/today-board";

export const metadata = { title: "Today · ShootStack" };

export default async function Today() {
  const user = await requireRole("HOUSE_ADMIN");
  return <Suspense fallback={null}><TodayBoard board={await todayBoard(requireHouseId(user))} /></Suspense>;
}
