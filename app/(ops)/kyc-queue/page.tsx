import { listKycQueue } from "@/lib/db/creators";
import { KycQueue } from "@/components/ops/kyc-queue";

export const metadata = { title: "KYC queue · ShootStack" };

export default async function KycPage() {
  const rows = await listKycQueue();
  return (
    <>
      <div className="mb-6"><h1 className="text-2xl md:text-3xl">KYC queue</h1><p className="mt-1 text-ink-2">Creators waiting to be activated. Check the ID, then decide.</p></div>
      <KycQueue rows={rows.map((r) => ({ ...r, dob: r.dob.toISOString(), createdAt: r.createdAt.toISOString() }))} />
    </>
  );
}
