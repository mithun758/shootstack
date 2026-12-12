import { notFound } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { jobSummary } from "@/lib/db/jobs";
import { JobComplete } from "@/components/warehouse/job-complete";

export default async function JobDone({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("WAREHOUSE");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const s = await jobSummary(user, id);
  if (!s) notFound();
  return <JobComplete summary={s} />;
}
