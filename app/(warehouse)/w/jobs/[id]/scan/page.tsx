import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { jobBrief } from "@/lib/db/jobs";
import { PickSession } from "@/components/warehouse/pick-session";

export default async function ScanJob({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("WAREHOUSE");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const brief = await jobBrief(user, id);
  if (!brief) notFound();
  if (brief.type !== "PICK") redirect(brief.scanHref);
  if (brief.status === "DONE") redirect(`/w/jobs/${id}/done`);
  return <PickSession brief={brief} />;
}
