import { requireRole } from "@/lib/auth/guards";
import { TopShell } from "@/components/shell/top-shell";
import { StatusPill } from "@/components/ui/status-pill";
import { Suspense } from "react";
import { ActiveRentalBar } from "@/components/creator/active-rental-bar";

export default async function CreatorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("CREATOR");
  const kyc = user.creator?.kycStatus ?? "PENDING";
  const banner = kyc === "ACTIVE" ? null : (
    <div role="status" className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-4 py-3 md:px-6">
        <StatusPill status={kyc === "REJECTED" ? "REJECTED" : "UNDER_REVIEW"} />
        <p className="text-sm text-ink-2">{kyc === "REJECTED" ? "We could not verify your account. Contact us and we will help." : "We are checking your ID. You can book as soon as that is done."}</p>
      </div>
    </div>
  );
  return (
    <TopShell role="CREATOR" nav={[{ href: "/shoots", label: "Shoots" }, { href: "/wallet", label: "Deposits" }]} banner={banner}
      footer={<Suspense fallback={null}><ActiveRentalBar creatorId={user.id} /></Suspense>}>
      {children}
    </TopShell>
  );
}
