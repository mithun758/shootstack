"use client";
import * as React from "react";
import { Lines } from "@/components/motion/reveal";
import { PillLink } from "@/components/ui/button";
import { onScroll } from "@/lib/scroll";
import { SectionMeta } from "./section-meta";

const LETTERS = ["S", "H", "O", "O", "T"];
/** The second O is the only letter in front of the camera. */
const FRONT = new Set([3]);

function Word({ owns, z }: { owns: (i: number) => boolean; z: number }) {
  // Both layers hold every letter, so their flex metrics are identical; the ones a layer does not own are hidden, not removed.
  return (
    <div aria-hidden className="poster" style={{ zIndex: z }} data-load="clip">
      <div className="poster-in">{LETTERS.map((l, i) => <span key={i} style={{ visibility: owns(i) ? "visible" : "hidden" }}>{l}</span>)}</div>
    </div>
  );
}

export function Hero({ specs, subject }: { specs: { label: string; value: string }[]; subject: React.ReactNode }) {
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    if (!document.documentElement.classList.contains("js")) return; // reduced motion: the finished page, nothing parts
    return onScroll((y) => {
      const el = ref.current; if (!el) return;
      el.style.setProperty("--p", String(Math.min(1, Math.max(0, y / el.offsetHeight))));
    });
  }, []);

  return (
    <section ref={ref} id="top" aria-labelledby="hero-h" className="hero relative isolate overflow-clip bg-stage">
      <SectionMeta n={1} name="Hero" clock />
      <div className="hero-copy relative z-[4] mx-auto w-full max-w-[1600px] px-5 md:px-8">
        <p className="mono text-fg-muted" data-load="up">Gear for paid shoots · Bengaluru · Pilot 01</p>
        <h1 id="hero-h" className="display mt-4 text-[clamp(34px,5.1vw,74px)] leading-[0.96]" aria-label="Your brief in. A shoot-ready kit out.">
          <Lines lines={["Your brief in.", "A shoot-ready", <span key="k" className="text-accent">kit out.</span>]} delay={0.1} load />
        </h1>
        <p className="mt-4 max-w-[38ch] text-[17px] text-ink-2" data-load="up" style={{ ["--d" as string]: "0.35s" }}>
          Drop the brief a brand sent you. We read it, build the kit, and hold the deposit until the gear is checked back in.
        </p>
        <div className="mt-5 flex flex-wrap gap-3" data-load="up" style={{ ["--d" as string]: "0.45s" }}>
          <PillLink variant="primary" href="/new-shoot">Start a shoot</PillLink>
          <PillLink variant="secondary" href="#how">See how it works</PillLink>
        </div>
        <dl className="mt-6 max-w-[420px] border-t border-line pt-2" data-load="up" style={{ ["--d" as string]: "0.55s" }}>
          {specs.map((s) => (
            <div key={s.label} className="flex items-baseline justify-between gap-4 py-1">
              <dt className="mono text-fg-muted">{s.label}</dt><dd className="mono tnum text-ink">{s.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mono mt-1 text-accent" data-load="up" style={{ ["--d" as string]: "0.6s" }}>Demo data, from the seeded world</p>
      </div>

      {/* back layer, subject, front layer: the second O passes in front of the camera */}
      <Word z={1} owns={(i) => !FRONT.has(i)} />
      <div className="subject" style={{ zIndex: 2 }} data-load="fade" aria-hidden={false}><div className="subject-in">{subject}</div></div>
      <Word z={3} owns={(i) => FRONT.has(i)} />
    </section>
  );
}
