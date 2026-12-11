"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { fundShootAction } from "@/app/(agency)/pay/actions";

/** The single action on the page. Sends the payer to the provider's hosted checkout. */
export function FundButton({ token }: { token: string }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  async function go() {
    setBusy(true); setError(undefined);
    const r = await fundShootAction(token).catch(() => ({ ok: false as const, message: "Something went wrong. Please try again." }));
    if (!r.ok) { setBusy(false); return setError(r.message); }
    window.location.assign(r.url); // stay in the loading state while the browser leaves
  }
  return (
    <div className="mt-8">
      <Button variant="primary" size="lg" loading={busy} onClick={go} className="w-full sm:w-auto">Fund shoot</Button>
      {error && <p role="alert" className="mono mt-3 text-accent">Error · {error}</p>}
    </div>
  );
}
