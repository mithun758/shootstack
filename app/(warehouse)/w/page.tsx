import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { listJobs } from "@/lib/db/jobs";
import { TasksList } from "@/components/warehouse/tasks-list";

export default async function Tasks() {
  const user = await requireRole("WAREHOUSE");
  const [jobs, house] = await Promise.all([listJobs(user), db.rentalHouse.findUniqueOrThrow({ where: { id: requireHouseId(user) }, select: { name: true } })]);
  return (
    <>
      <p className="mono text-fg-muted">{house.name.toUpperCase()}</p>
      <h1 className="display mt-1 text-[44px] leading-[0.95]">Tasks.</h1>
      <TasksList jobs={jobs} />
    </>
  );
}
