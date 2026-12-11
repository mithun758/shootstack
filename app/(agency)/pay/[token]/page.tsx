import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { getPayPage } from "@/lib/db/payments";
import { IST } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { FundButton } from "@/components/pay/fund-button";

// A private link: never indexed, never leaked through the Referer header.
export const metadata: Metadata = { title: "Fund a shoot · ShootStack", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ paid?: string }> }) {
  const { token } = await params;
  const { paid } = await searchParams;
  const page = await getPayPage(token);
  if (!page) notFound();

  const type = page.shootType ? SHOOT_TYPE_LABEL[page.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? page.shootType : "Production";
  const funded = page.state === "paid";
  return (
    <main className="min-h-dvh bg-canvas text-ink">
      <div className="mx-auto max-w-[560px] px-4 py-10 md:py-16">
        <p className="font-heading text-base font-semibold">ShootStack</p>

        {page.state === "inactive" ? (
          <section className="mt-10" aria-labelledby="h">
            <h1 id="h" className="text-2xl">This link is no longer active</h1>
            <p className="mt-2 text-ink-2">The shoot it was for has changed. Ask {page.creatorName} to send you a new one.</p>
          </section>
        ) : (
          <>
            <h1 className="mt-10 text-2xl md:text-3xl">{funded ? "This shoot is funded" : `Fund ${page.creatorName}'s shoot`}</h1>
            <p className="mt-2 text-ink-2">
              {funded ? (paid ? "Thank you. Your payment has been received." : "The production budget has been paid. Nothing more to do here.")
                : `${page.creatorName} (${page.handle}) has asked you to fund the gear for a ${type.toLowerCase()} shoot.`}
            </p>
            {funded && <p role="status" className="mt-4 inline-flex items-center gap-2 rounded-chip px-2 py-1 text-sm font-medium text-mint" style={{ background: "color-mix(in srgb, var(--mint) 14%, transparent)" }}><CheckCircle2 size={16} strokeWidth={1.5} aria-hidden />Paid</p>}

            <section className="mt-8 rounded-card border border-line bg-surface p-5 shadow-elevated" aria-label="Payment details">
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-ink-2">Shoot</dt><dd>{type} shoot</dd></div>
                <div><dt className="text-xs text-ink-2">Gear from</dt><dd>{page.houseName}</dd></div>
                {page.pickupAt && <div><dt className="text-xs text-ink-2">Pickup</dt><dd>{IST.format(page.pickupAt)}</dd></div>}
                {page.returnAt && <div><dt className="text-xs text-ink-2">Return</dt><dd>{IST.format(page.returnAt)}</dd></div>}
              </dl>

              <h2 className="mt-6 text-xs font-medium text-ink-2">Kit{page.days ? ` for ${page.days} ${page.days === 1 ? "day" : "days"}` : ""}</h2>
              <ul className="mt-2 divide-y divide-line text-sm">
                {page.lines.map((l) => <li key={l.id} className="flex justify-between gap-4 py-2.5"><span className="min-w-0">{l.name}</span><span className="tnum shrink-0">{formatInr(l.rentalPaise)}</span></li>)}
                {page.adjustmentPaise !== 0 && <li className="flex justify-between gap-4 py-2.5 text-ink-2"><span>Agreed adjustment</span><span className="tnum shrink-0">{page.adjustmentPaise < 0 ? "-" : ""}{formatInr(Math.abs(page.adjustmentPaise))}</span></li>}
              </ul>
              <p className="mt-3 flex items-baseline justify-between border-t border-line pt-3"><span className="text-base font-semibold">Total to fund</span><span className="tnum font-heading text-2xl font-semibold" aria-label={formatInr(page.totalPaise)}>{formatInr(page.totalPaise)}</span></p>
            </section>

            {!funded && (
              <>
                <FundButton token={token} />
                <p className="mt-4 text-sm text-ink-2">The security deposit is paid separately by {page.creatorName.split(" ")[0]} and is refunded after the gear comes back. You are not asked to cover it.</p>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
