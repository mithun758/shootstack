import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MetaFrame } from "@/components/shell/meta-frame";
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
    <>
      <MetaFrame code="PAYMENT LINK" />
      <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-[14px]">
        <div className="mx-auto flex h-full max-w-[1100px] items-center justify-between px-5 md:px-8">
          <span className="display text-[16px] font-extrabold tracking-[-0.035em]">SHOOTSTACK<span className="text-accent">.</span></span>
          <span className="mono text-fg-muted">Private payment link</span>
        </div>
      </header>
      <main className="min-h-dvh bg-canvas pt-16 text-ink">
        <div className="mx-auto max-w-[1100px] px-5 py-12 md:px-8 md:py-20">
          {page.state === "inactive" ? (
            <section aria-labelledby="h">
              <p className="mono mb-6 border-b border-line pb-3 text-accent">Link closed</p>
              <h1 id="h" className="display-xl">This link is no longer active.</h1>
              <p className="body-copy mt-6 text-[17px] text-ink-2">The shoot it was for has changed. Ask {page.creatorName} to send you a new one.</p>
            </section>
          ) : (
            <>
              <p className="mono mb-6 flex items-center gap-4 border-b border-line pb-3 text-fg-muted"><span className="text-accent">{funded ? "Funded" : "Fund a shoot"}</span><span>{page.houseName}</span></p>
              <h1 className="display-xl">{funded ? "This shoot is funded." : `Fund ${page.creatorName}’s shoot.`}</h1>
              <p className="body-copy mt-6 text-[17px] text-ink-2">
                {funded ? (paid ? "Thank you. Your payment has been received." : "The production budget has been paid. Nothing more to do here.")
                  : `${page.creatorName} (${page.handle}) has asked you to fund the gear for a ${type.toLowerCase()} shoot.`}
              </p>
              {funded && <p role="status" className="mono mt-6 flex items-center gap-3 text-ink"><span aria-hidden className="inline-block size-[9px] rounded-pill bg-ink" />Paid</p>}

              <section className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" aria-label="Payment details">
                <div>
                  <dl className="border-t border-line text-sm">
                    <div className="flex justify-between gap-6 border-b border-line py-3"><dt className="mono text-fg-muted">Shoot</dt><dd>{type} shoot</dd></div>
                    <div className="flex justify-between gap-6 border-b border-line py-3"><dt className="mono text-fg-muted">Gear from</dt><dd>{page.houseName}</dd></div>
                    {page.pickupAt && <div className="flex justify-between gap-6 border-b border-line py-3"><dt className="mono text-fg-muted">Pickup</dt><dd className="tnum">{IST.format(page.pickupAt)}</dd></div>}
                    {page.returnAt && <div className="flex justify-between gap-6 border-b border-line py-3"><dt className="mono text-fg-muted">Return</dt><dd className="tnum">{IST.format(page.returnAt)}</dd></div>}
                  </dl>
                  <h2 className="mono mt-10 font-normal text-fg-muted">Kit{page.days ? ` for ${page.days} ${page.days === 1 ? "day" : "days"}` : ""}</h2>
                  <ul className="mt-2 border-t border-line text-sm">
                    {page.lines.map((l) => <li key={l.id} className="flex justify-between gap-4 border-b border-line py-3"><span className="min-w-0">{l.name}</span><span className="mono tnum shrink-0">{formatInr(l.rentalPaise)}</span></li>)}
                    {page.adjustmentPaise !== 0 && <li className="flex justify-between gap-4 border-b border-line py-3 text-ink-2"><span>Agreed adjustment</span><span className="mono tnum shrink-0">{page.adjustmentPaise < 0 ? "-" : ""}{formatInr(Math.abs(page.adjustmentPaise))}</span></li>}
                  </ul>
                </div>
                <div className="lg:pt-8">
                  <p className="mono text-fg-muted">Total to fund</p>
                  <p className="display tnum mt-2 text-[clamp(56px,9vw,120px)] leading-[0.9]" aria-label={formatInr(page.totalPaise)}>{formatInr(page.totalPaise)}</p>
                  {!funded && (
                    <>
                      <FundButton token={token} />
                      <p className="mono mt-6 normal-case tracking-[0.04em] text-fg-muted">The security deposit is paid separately by {page.creatorName.split(" ")[0]} and is refunded after the gear comes back. You are not asked to cover it.</p>
                    </>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}
