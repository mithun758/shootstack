"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/overlays";
import { Odometer } from "@/components/ui/odometer";
import { StatusLabel } from "@/components/ui/status-pill";
import { formatInr } from "@/lib/domain/money";
import { createAgencyLinkAction, simulateCreatorPaymentAction, startCreatorPaymentAction } from "@/app/(creator)/shoots/[id]/payment-actions";

export interface FundingDTO {
  rows: { kind: "RENTAL" | "DEPOSIT"; payer: "AGENCY" | "CREATOR"; amountPaise: number; paid: boolean }[];
  fullyFunded: boolean;
  agencyUrl: string | null;
  deposit: { heldPaise: number; deductedPaise: number; status: string } | null;
}

interface Checkout { mode: "razorpay" | "simulated"; keyId: string | null; orderId: string; amountPaise: number; description: string; kinds: string[] }
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void } } }

function loadCheckoutScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.async = true;
    s.onload = () => resolve(); s.onerror = () => reject(new Error("load"));
    document.body.appendChild(s);
  });
}

export function FundingPanel({ bookingId, houseName, pickupLabel, funding }: { bookingId: string; houseName: string; pickupLabel: string | null; funding: FundingDTO }) {
  const router = useRouter();
  const [agencyUrl, setAgencyUrl] = React.useState(funding.agencyUrl);
  const [busy, setBusy] = React.useState<null | "link" | "pay">(null);
  const [test, setTest] = React.useState<Checkout | null>(null);
  const [copied, setCopied] = React.useState(false);

  const owed = funding.rows.filter((r) => r.payer === "CREATOR" && !r.paid);
  const owedTotal = owed.reduce((s, r) => s + r.amountPaise, 0);
  const agencyRow = funding.rows.find((r) => r.payer === "AGENCY");
  const needsLink = !!agencyRow && !agencyRow.paid;

  React.useEffect(() => setAgencyUrl(funding.agencyUrl), [funding.agencyUrl]);

  async function sendToAgency() {
    setBusy("link");
    const r = await createAgencyLinkAction(bookingId).catch(() => ({ ok: false as const, message: "We could not create the link. Try again." }));
    setBusy(null);
    if (!r.ok) return toast.error(r.message);
    setAgencyUrl(r.url);
    toast.success("Payment link ready. Send it to your agency.");
  }

  async function copy() {
    if (!agencyUrl) return;
    try { await navigator.clipboard.writeText(agencyUrl); setCopied(true); toast.success("Link copied"); setTimeout(() => setCopied(false), 2000); }
    catch { toast.error("Could not copy. Select the link and copy it."); }
  }

  async function pay() {
    setBusy("pay");
    const r = await startCreatorPaymentAction(bookingId).catch(() => ({ ok: false as const, message: "We could not start the payment. Try again." }));
    if (!r.ok) { setBusy(null); return toast.error(r.message); }
    const c = r.checkout as Checkout;
    if (c.mode === "simulated") { setBusy(null); return setTest(c); }
    try {
      await loadCheckoutScript();
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(); // the token, not a hard-coded colour
      new window.Razorpay!({
        key: c.keyId, order_id: c.orderId, amount: c.amountPaise, currency: "INR", name: "ShootStack", description: c.description, theme: { color: accent },
        handler: () => { toast.success("Payment received. Confirming with the bank..."); router.refresh(); },
        modal: { ondismiss: () => setBusy(null) },
      }).open();
      setBusy(null);
    } catch { setBusy(null); toast.error("We could not open the payment window. Check your connection and try again."); }
  }

  async function payTest() {
    if (!test) return;
    setBusy("pay");
    const r = await simulateCreatorPaymentAction(test.orderId).catch(() => ({ ok: false as const, message: "The test payment did not go through." }));
    setBusy(null);
    if (!r.ok) return toast.error(r.message);
    setTest(null); toast.success("Test payment received"); router.refresh();
  }

  const share = agencyUrl ? `Hi, could you fund the gear for my shoot? It takes a minute: ${agencyUrl}` : "";
  return (
    <section aria-labelledby="fund-h" className="space-y-6 border-t border-ink pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="fund-h" className="mono font-normal text-fg-muted">{funding.fullyFunded ? "Funded" : "Fund your shoot"}</h2>
        <StatusLabel status={funding.fullyFunded ? "FUNDED" : "AWAITING_PAYMENT"} />
      </div>

      {funding.fullyFunded
        ? <p className="text-[17px] text-ink-2" role="status">Everything is paid. {pickupLabel ? `Collect your gear on ${pickupLabel} from ${houseName}.` : `Collect your gear from ${houseName}.`}</p>
        : <p className="text-[17px] text-ink-2">Two payments confirm the order. Your dates are held while you sort them.</p>}

      <ul className="border-t border-line">
        {funding.rows.map((r) => (
          <li key={r.kind} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 border-b border-line py-4">
            <div><p className="text-[17px] font-medium">{r.kind === "RENTAL" ? "Rental" : "Security deposit"}</p>
              <p className="mono text-fg-muted">{r.kind === "DEPOSIT" ? "Paid by you · refunded after return" : r.payer === "AGENCY" ? "Paid by your agency" : "Paid by you"}</p></div>
            <div className="flex items-center gap-4"><Odometer paise={r.amountPaise} className="text-xl font-semibold" /><StatusLabel status={r.paid ? "PAID" : "PENDING"} /></div>
          </li>
        ))}
      </ul>

      {funding.deposit && <p className="mono text-fg-muted">Deposit held safely · {formatInr(funding.deposit.heldPaise - funding.deposit.deductedPaise)} · it comes back after the gear is checked in, minus anything agreed for damage</p>}

      {needsLink && (
        <div className="space-y-3">
          <h3 className="mono font-normal text-fg-muted">Rental, paid by your agency</h3>
          {!agencyUrl ? (
            <Button loading={busy === "link"} onClick={sendToAgency}>Send to my agency</Button>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-3">
                <input readOnly aria-label="Payment link for your agency" value={agencyUrl} onFocus={(e) => e.currentTarget.select()} className="mono min-h-11 min-w-0 flex-1 border-0 border-b border-line-strong bg-transparent px-0 text-[12px] normal-case tracking-normal text-ink" />
                <Button onClick={copy} aria-label="Copy link">{copied ? "Copied" : "Copy"}</Button>
              </div>
              <div className="flex flex-wrap gap-x-6">
                <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" className="link-draw mono inline-flex min-h-11 items-center">WhatsApp</a>
                <a href={`mailto:?subject=${encodeURIComponent("Please fund my shoot")}&body=${encodeURIComponent(share)}`} className="link-draw mono inline-flex min-h-11 items-center">Email</a>
                <a href={agencyUrl} target="_blank" rel="noopener noreferrer" className="link-draw mono inline-flex min-h-11 items-center">Open the page</a>
              </div>
            </div>
          )}
        </div>
      )}

      {owed.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <p className="mono">{owed.length > 1 ? "Rental and deposit" : "Security deposit"} · <span className="tnum">{formatInr(owedTotal)}</span></p>
          <Button variant="primary" size="lg" loading={busy === "pay"} onClick={pay}>{owed.length > 1 ? `Pay ${formatInr(owedTotal)}` : `Pay deposit ${formatInr(owedTotal)}`}</Button>
        </div>
      )}

      <Modal open={!!test} onOpenChange={(o) => !o && setTest(null)} title="Test payment" description="Razorpay is not connected here, so this test screen stands in for it. No money moves.">
        <p className="display tnum text-4xl">{test ? formatInr(test.amountPaise) : ""}</p>
        <div className="mt-6 flex justify-end gap-3"><Button variant="ghost" onClick={() => setTest(null)}>Cancel</Button><Button variant="primary" loading={busy === "pay"} onClick={payTest}>Pay (test)</Button></div>
      </Modal>
    </section>
  );
}
