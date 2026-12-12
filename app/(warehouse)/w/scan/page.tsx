import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { listJobs } from "@/lib/db/jobs";

/** The Scan tab goes to the job in hand: one already started, else the next one due. */
export default async function ScanTab() {
  const user = await requireRole("WAREHOUSE");
  const jobs = (await listJobs(user)).filter((j) => j.section !== "DONE" && j.status !== "WAITING" && j.status !== "BLOCKED");
  const mine = jobs.find((j) => j.status === "IN_PROGRESS") ?? jobs.find((j) => j.claim === "MINE") ?? jobs[0];
  redirect(mine ? mine.href : "/w");
}
