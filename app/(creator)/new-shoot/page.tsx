import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { bookingEligibility } from "@/lib/domain/eligibility";
import { BriefForm } from "@/components/creator/brief-form";

export const metadata = { title: "New shoot · ShootStack" };

export default async function NewShoot() {
  const user = await requireRole("CREATOR");
  if (!bookingEligibility(user.creator?.kycStatus).ok) redirect("/shoots"); // pending accounts cannot book
  return <BriefForm />;
}
