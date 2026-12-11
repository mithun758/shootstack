import { Nav } from "@/components/shell/nav";
import { PillLink } from "@/components/ui/button";

export const metadata = { title: "Not found · ShootStack" };

/**
 * One calm page for every 404. A page that is not for your account looks exactly like a page that does not exist, so it
 * says both, and gives a way on: back to the site, or to your own home (the sign-in page sends signed-in people there).
 */
export default function NotFound() {
  return (
    <>
      <Nav home="/" links={[]} cta={<PillLink variant="secondary" href="/">Back to site</PillLink>} />
      <main className="mx-auto flex min-h-dvh max-w-[1100px] flex-col justify-center px-5 pb-16 pt-24 md:px-8">
        <p className="mono text-fg-muted">404 · Not found</p>
        <h1 className="display mt-5 text-[clamp(56px,11vw,160px)] leading-[0.88]">Not here.</h1>
        <p className="body-copy mt-6 text-[17px] text-ink-2">This page does not exist, or it is not for the account you are signed in with. If you were trying to start a shoot, you need a renter account.</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <PillLink variant="primary" size="lg" href="/login">Go to my home</PillLink>
          <PillLink variant="secondary" size="lg" href="/">Back to site</PillLink>
        </div>
      </main>
    </>
  );
}
