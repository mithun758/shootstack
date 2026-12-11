"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, ExternalLink, Mail, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DepositRing } from "@/components/ui/booking";
import { Modal } from "@/components/ui/overlays";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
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

  // Money can arrive from somewhere else (the agency, a webhook), so look again while this page is open.
  React.useEffect(() => {
    if (funding.fullyFunded) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 6000);
    return () => clearInterval(t);
  }, [funding.fullyFunded, router]);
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
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim(); // the token, not a hard-coded colour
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
    <section aria-labelledby="fund-h" className="rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="fund-h" className="font-heading text-lg font-semibold">{funding.fullyFunded ? "Funded" : "Fund your shoot"}</h2>
        <StatusPill status={funding.fullyFunded ? "FUNDED" : "AWAITING_PAYMENT"} />
      </div>

      {funding.fullyFunded ? (
        <p className="mt-2 text-ink-2" role="status">Everything is paid. {pickupLabel ? `Collect your gear on ${pickupLabel} from ${houseName}.` : `Collect your gear from ${houseName}.`}</p>
      ) : <p className="mt-2 text-ink-2">Two payments confirm the booking. Your dates are held while you sort them.</p>}

      <ul className="mt-4 divide-y divide-line rounded-card border border-line text-sm">
        {funding.rows.map((r) => (
          <li key={r.kind} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div><p className="font-medium">{r.kind === "RENTAL" ? "Rental" : "Security deposit"}</p>
              <p className="text-xs text-ink-2">{r.kind === "DEPOSIT" ? "Paid by you, refunded after return" : r.payer === "AGENCY" ? "Paid by your agency" : "Paid by you"}</p></div>
            <div className="flex items-center gap-3"><Odometer paise={r.amountPaise} className="font-semibold" /><StatusPill status={r.paid ? "PAID" : "PENDING"} /></div>
          </li>
        ))}
      </ul>

      {funding.deposit && (
        <div className="mt-4 flex items-center gap-4 rounded-card border border-line p-3">
          <DepositRing size={96} tone="amber" heldPaise={funding.deposit.heldPaise - funding.deposit.deductedPaise} deductedPaise={funding.deposit.deductedPaise} totalPaise={funding.deposit.heldPaise} />
          <div className="text-sm"><p className="font-medium">Deposit held safely</p><p className="text-ink-2">It comes back to you after the gear is checked in, minus anything agreed for damage.</p></div>
        </div>
      )}

      {needsLink && (
        <div className="mt-5 space-y-3">
          <h3 className="text-sm font-medium">Rental, paid by your agency</h3>
          {!agencyUrl ? (
            <Button loading={busy === "link"} onClick={sendToAgency}><Send size={16} strokeWidth={1.5} aria-hidden />Send to my agency</Button>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input readOnly aria-label="Payment link for your agency" value={agencyUrl} onFocus={(e) => e.currentTarget.select()} className="min-h-11 min-w-0 flex-1 rounded-control border border-line-strong bg-sunken px-3 font-mono text-xs text-ink" />
                <Button onClick={copy} aria-label="Copy link">{copied ? <Check size={16} strokeWidth={1.5} aria-hidden /> : <Copy size={16} strokeWidth={1.5} aria-hidden />}{copied ? "Copied" : "Copy"}</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-3 text-sm font-medium hover:bg-elevated"><MessageCircle size={16} strokeWidth={1.5} aria-hidden />WhatsApp<span className="sr-only"> (opens in a new tab)</span></a>
                <a href={`mailto:?subject=${encodeURIComponent("Please fund my shoot")}&body=${encodeURIComponent(share)}`} className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-3 text-sm font-medium hover:bg-elevated"><Mail size={16} strokeWidth={1.5} aria-hidden />Email</a>
                <a href={agencyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-iris-text underline-offset-4 hover:underline"><ExternalLink size={16} strokeWidth={1.5} aria-hidden />Preview what your agency sees<span className="sr-only"> (opens in a new tab)</span></a>
              </div>
            </div>
          )}
        </div>
      )}

      {owed.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-sm text-ink-2">{owed.length > 1 ? "Rental and deposit" : "Security deposit"} · <span className="tnum font-medium text-ink">{formatInr(owedTotal)}</span></p>
          <Button variant="primary" loading={busy === "pay"} onClick={pay}>{owed.length > 1 ? `Pay ${formatInr(owedTotal)}` : `Pay deposit ${formatInr(owedTotal)}`}</Button>
        </div>
      )}

      <Modal open={!!test} onOpenChange={(o) => !o && setTest(null)} title="Test payment" description="Razorpay is not connected here, so this test screen stands in for it. No money moves.">
        <p className="tnum font-heading text-2xl font-semibold">{test ? formatInr(test.amountPaise) : ""}</p>
        <div className="mt-4 flex justify-end gap-2"><Button onClick={() => setTest(null)}>Cancel</Button><Button variant="primary" loading={busy === "pay"} onClick={payTest}>Pay (test)</Button></div>
      </Modal>
    </section>
  );
}
