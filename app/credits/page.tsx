import Link from "next/link";
import { listCredits } from "@/lib/db/gear-images";
import { modelByKey } from "@/lib/gear-catalogue";
import { attributionFor } from "@/lib/gear-image";
import { Nav } from "@/components/shell/nav";

export const metadata = { title: "Picture credits · ShootStack" };
export const revalidate = 300;

/** Every picture of gear we show that is not our own photograph, with whose it is, its licence and where it came from. */
export default async function CreditsPage() {
  const rows = await listCredits().catch(() => []);
  return (
    <>
      <Nav home="/" links={[{ href: "/gear", label: "Gear" }]} />
      <main className="mx-auto w-full max-w-[1200px] px-4 py-12 md:px-6">
        <p className="mono mb-4 border-b border-line pb-3 text-accent">CREDITS</p>
        <h1 className="display-xl mb-4">Picture credits.</h1>
        <p className="body-copy mb-10 max-w-[60ch] text-ink-2">Most pictures of gear here are photographs we took of our own units. The ones below come from others, who share them under a free licence. Thank you to everyone listed.</p>
        {rows.length === 0 ? <p className="mono border-t border-line pt-4 text-fg-muted" data-credits-empty>NO THIRD-PARTY PICTURES · EVERYTHING HERE IS OUR OWN</p> : (
          <ul className="border-t border-line" data-credits>
            {rows.map((r) => { const a = attributionFor(r); return (
              <li key={r.id} className="grid grid-cols-1 gap-x-6 gap-y-1 border-b border-line py-3 md:grid-cols-[16rem_1fr_auto]">
                <Link href={`/gear/item/${r.modelKey}`} className="link-draw">{modelByKey(r.modelKey)?.name ?? r.modelKey}</Link>
                <span className="mono text-fg-muted">{a?.text}</span>
                {r.sourceUrl && <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="link-draw mono text-ink">SOURCE</a>}
              </li>
            ); })}
          </ul>
        )}
      </main>
    </>
  );
}
