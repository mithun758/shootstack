import { requireRole } from "@/lib/auth/guards";
import { listKycQueue } from "@/lib/db/creators";
import { KycQueue } from "@/components/ops/kyc-queue";

export const metadata = { title: "KYC queue · ShootStack" };

// Every page checks the role itself, before it fetches anything: a layout and its page render side by side, so a layout's 404 alone does not stop the page's data from being read.
export default async function KycPage() {
  await requireRole("OPS");
  const rows = await listKycQueue();
  return (
    <>
      <div className="mb-6"><h1 className="text-2xl md:text-3xl">KYC queue</h1><p className="mt-1 text-ink-2">Creators waiting to be activated. Check the ID, then decide.</p></div>
      <KycQueue rows={rows.map((r) => ({ ...r, dob: r.dob.toISOString(), createdAt: r.createdAt.toISOString() }))} />
    </>
  );
}
