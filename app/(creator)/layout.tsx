import { requireRole } from "@/lib/auth/guards";
import { CreatorShell } from "@/components/shell/creator-shell";
import { StatusLabel } from "@/components/ui/status-pill";
import { Suspense } from "react";
import { ActiveRentalBar } from "@/components/creator/active-rental-bar";

export default async function CreatorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("CREATOR");
  const kyc = user.creator?.kycStatus ?? "PENDING";
  const banner = kyc === "ACTIVE" ? null : (
    <div role="status" className="border-b border-line">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-5 py-3 md:px-8">
        <StatusLabel status={kyc === "REJECTED" ? "REJECTED" : "UNDER_REVIEW"} />
        <p className="text-sm text-ink-2">{kyc === "REJECTED" ? "We could not verify your account. Contact us and we will help." : "We are checking your ID. You can book as soon as that is done."}</p>
      </div>
    </div>
  );
  return (
    <CreatorShell banner={banner} footer={<Suspense fallback={null}><ActiveRentalBar creatorId={user.id} /></Suspense>}>
      {children}
    </CreatorShell>
  );
}
