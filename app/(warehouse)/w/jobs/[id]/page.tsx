import { notFound } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { jobBrief } from "@/lib/db/jobs";
import { JobBrief } from "@/components/warehouse/job-brief";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("WAREHOUSE");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const brief = await jobBrief(user, id); // scoped to this house in the query
  if (!brief) notFound();
  return <JobBrief brief={brief} />;
}
