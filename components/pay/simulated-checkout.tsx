"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { simulateAgencyPaymentAction } from "@/app/(agency)/pay/actions";

export function SimulatedCheckoutButton({ reference, amountLabel }: { reference: string; amountLabel: string }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  async function pay() {
    setBusy(true); setError(undefined);
    const r = await simulateAgencyPaymentAction(reference).catch(() => ({ ok: false as const, message: "Something went wrong." }));
    if (!r.ok) { setBusy(false); return setError(r.message); }
    window.location.assign(r.url);
  }
  return (
    <div className="mt-6">
      <Button variant="primary" size="lg" loading={busy} onClick={pay} className="w-full">Pay {amountLabel} (test)</Button>
      {error && <p role="alert" className="mt-3 text-sm text-coral">{error}</p>}
    </div>
  );
}
