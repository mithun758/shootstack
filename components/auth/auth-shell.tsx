import { Nav } from "@/components/shell/nav";
import { PillLink } from "@/components/ui/button";
import { MetaFrame } from "@/components/shell/meta-frame";
import { StackPoster } from "./stack-poster";
import { Lines } from "@/components/motion/reveal";

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";

/** Two columns on the page ground: the form on the left, the poster on the right. Shared by sign-in and sign-up. */
export function AuthShell({ eyebrow, title, titleLines, lede, aside, children }: { eyebrow: string; title: string; titleLines: string[]; lede?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <Nav home="/" links={[]} cta={<PillLink variant="secondary" href="/">Back to site</PillLink>} />
      <MetaFrame leftOnly code={`SECURE · OTP · V${VERSION.toUpperCase()}`} />
      <main className="grid min-h-dvh pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="flex min-w-0 flex-col justify-center px-5 py-10 md:px-10 lg:px-16" aria-labelledby="auth-h">
          <p className="mono text-fg-muted" data-load="up">{eyebrow}</p>
          <h1 id="auth-h" className="display mt-5 text-[clamp(56px,9vw,132px)] leading-[0.88]" aria-label={title}><Lines lines={titleLines} load /></h1>
          {lede && <p className="body-copy mt-6 text-[17px] text-ink-2" data-load="up" style={{ ["--d" as string]: "0.3s" }}>{lede}</p>}
          <div className="mt-10 max-w-[520px]" data-load="up" style={{ ["--d" as string]: "0.4s" }}>{children}</div>
          {aside}
        </section>
        <div className="order-last min-h-[320px] lg:order-none lg:min-h-0"><StackPoster className="h-full min-h-[320px] lg:min-h-[calc(100dvh-4rem)]" /></div>
      </main>
    </>
  );
}
