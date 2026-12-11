"use client";
import * as React from "react";

const IST = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });

/** Local time in India, ticking each 20 s. Empty on the server so nothing mismatches. */
export function useIstClock() {
  const [t, setT] = React.useState("");
  React.useEffect(() => {
    const tick = () => setT(IST.format(new Date()));
    tick();
    const id = window.setInterval(tick, 20_000);
    return () => window.clearInterval(id);
  }, []);
  return t;
}

/**
 * The constant layer of small mono metadata pinned to the corners of every screen. It is what lets the big type
 * read as design and not as a banner. Decorative duplicates of what the page already says, so it is hidden from
 * assistive technology and never takes pointer events.
 */
export function MetaFrame({ code, step, total, place = "BLR 12.97°N 77.59°E", tone, leftOnly }: { code?: string; step?: number; total?: number; place?: string; tone?: "ink" | "ground"; leftOnly?: boolean }) {
  const time = useIstClock();
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div data-meta aria-hidden className={`mono pointer-events-none fixed inset-0 z-20 hidden text-[10px] md:block ${tone === "ground" ? "text-[var(--muted-on-ink)]" : "text-fg-muted"}`}>
      <span className="absolute bottom-5 left-6 tnum">{code ?? "SHOOTSTACK"}{step !== undefined && total !== undefined ? ` · ${pad(step)} / ${pad(total)}` : ""}{leftOnly ? ` · ${place}${time ? ` · IST ${time}` : ""}` : ""}</span>
      {!leftOnly && <span className="absolute bottom-5 right-6 tnum">{place}{time ? ` · IST ${time}` : ""}</span>}
    </div>
  );
}
