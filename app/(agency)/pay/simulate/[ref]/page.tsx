import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { devAuthEnabled } from "@/lib/auth/session";
import { formatInr } from "@/lib/domain/money";
import { SimulatedCheckoutButton } from "@/components/pay/simulated-checkout";

export const metadata = { title: "Test payment · ShootStack", robots: { index: false } };

/** Stands in for Razorpay's hosted payment page while there are no live test keys. Development only. */
export default async function SimulatedPay({ params }: { params: Promise<{ ref: string }> }) {
  if (!devAuthEnabled()) notFound();
  const { ref } = await params;
  const rows = /^sim_plink_[a-f0-9]{10,}$/.test(ref) ? await db.payment.findMany({ where: { groupRef: ref } }) : [];
  if (rows.length === 0) notFound();
  const waiting = rows.filter((r) => r.status === "CREATED");
  const amount = waiting.reduce((s, r) => s + r.amountPaise, 0);
  return (
    <main className="min-h-dvh bg-canvas text-ink">
      <div className="mx-auto max-w-[420px] px-4 py-16">
        <p className="rounded-control border border-amber px-3 py-2 text-sm text-amber" role="note">Test mode. This page stands in for the payment provider. No money moves.</p>
        <h1 className="mt-8 text-2xl">{waiting.length ? "Complete payment" : "Already paid"}</h1>
        {waiting.length > 0 && <p className="tnum mt-2 font-heading text-3xl font-semibold" aria-label={formatInr(amount)}>{formatInr(amount)}</p>}
        {waiting.length > 0 ? <SimulatedCheckoutButton reference={ref} amountLabel={formatInr(amount)} /> : <p className="mt-2 text-ink-2">This payment has already been made.</p>}
      </div>
    </main>
  );
}
