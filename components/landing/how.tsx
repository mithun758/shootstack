"use client";
import * as React from "react";
import { LensFront } from "./svg/lens-front";
import { onScroll } from "@/lib/scroll";
import { SectionMeta } from "./section-meta";

const STEPS = [
  { name: "Brief", text: "Drop the brief a brand sent you. A PDF or a paragraph, whichever it came as." },
  { name: "Reading brief", text: "We read it for shoot type, days, location, light and deliverables, one field at a time." },
  { name: "Kit", text: "A kit is built from what we read, with each day rate, each deposit and a live total." },
  { name: "Order", text: "Pick dates against live availability, then pay now or send the link to your agency." },
  { name: "Handover", text: "Scan at pickup, check every part, take four photos. The same at return, and the deposit goes back." },
] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * 320vh tall, with a 100svh stage pinned inside. One progress number (0 to 1) drives the focus ring's rotation,
 * the marquee's opposing travel and the readout, so the number on screen tells the truth about the ring.
 */
export function How() {
  const section = React.useRef<HTMLElement>(null);
  const readout = React.useRef<HTMLSpanElement>(null);
  const [step, setStep] = React.useState(0);
  const stepRef = React.useRef(0);

  React.useEffect(() => {
    const el = section.current; if (!el) return;
    return onScroll(() => {
      const r = el.getBoundingClientRect();
      const travel = el.offsetHeight - window.innerHeight;
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, travel)));
      const reduced = !document.documentElement.classList.contains("js");
      const angle = reduced ? 0 : p * 360;
      el.style.setProperty("--p", String(reduced ? 0 : p));
      el.style.setProperty("--rot", `${angle}deg`);
      const s = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length));
      if (readout.current) readout.current.textContent = `${pad(s + 1)} / ${pad(STEPS.length)} · ${STEPS[s].name.toUpperCase()} · ${angle.toFixed(1)}°`;
      if (s !== stepRef.current) { stepRef.current = s; setStep(s); }
    });
  }, []);

  return (
    <section ref={section} id="how" aria-labelledby="how-h" className="how relative bg-canvas">
      <div className="how-stage">
        <SectionMeta n={3} name="How it works" />
        <div className="how-marquee" aria-hidden><div className="how-track">{[0, 1, 2].map((i) => <span key={i}>BRIEF TO KIT&nbsp;&nbsp;</span>)}</div></div>
        <div className="how-lens"><LensFront className="h-auto w-full" /></div>

        <div className="how-copy mx-auto w-full max-w-[1600px] px-5 md:px-8">
          <p className="mono text-fg-muted">03 · How it works</p>
          <h2 id="how-h" className="display mt-4 text-[clamp(34px,5vw,72px)]">Five steps, one scroll.</h2>
          <ol className="mt-6 max-w-[34ch]" aria-label="The five steps">
            {STEPS.map((s, i) => (
              <li key={s.name} className="how-step" data-on={i === step} aria-current={i === step ? "step" : undefined}>
                <span className="mono text-accent">{pad(i + 1)} · {s.name}</span>
                <span className="mt-1 block text-[17px] text-ink">{s.text}</span>
              </li>
            ))}
          </ol>
        </div>
        <span className="mono absolute bottom-5 left-5 hidden text-fg-muted md:left-8 md:block">How it works · 5 steps</span>
        <span ref={readout} aria-hidden className="how-readout mono tnum absolute bottom-5 right-5 text-ink md:right-8">01 / 05 · BRIEF · 0.0°</span>
      </div>
    </section>
  );
}
