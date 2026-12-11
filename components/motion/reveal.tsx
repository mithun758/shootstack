"use client";
import * as React from "react";
import { REVEAL_OBSERVER } from "./presets";
import { onScroll } from "@/lib/scroll";

/**
 * The one IntersectionObserver. Anything marked data-reveal waits for the screen, then gets `.in` and is let go.
 * Elements already on screen at load are revealed on requestAnimationFrame and never observed: on a short
 * viewport they can sit inside the observer's negative bottom margin, never intersect, and stay invisible for good.
 * Without the `js` class (reduced motion, no script) nothing is hidden, so this does nothing.
 */
let started = false;
function start() {
  if (started || typeof document === "undefined") return;
  started = true;
  const root = document.documentElement;
  if (!root.classList.contains("js")) return;

  const pending = new Set<Element>();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); pending.delete(e.target); }
  }, REVEAL_OBSERVER);
  // The last stretch of a page sits inside the observer's bottom margin and can never intersect. Once the page
  // has been scrolled to its end, anything still waiting and actually on screen is revealed.
  onScroll(() => {
    if (!pending.size || window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 2) return;
    pending.forEach((el) => { const r = el.getBoundingClientRect(); if (r.top < window.innerHeight && r.bottom > 0) { el.classList.add("in"); io.unobserve(el); pending.delete(el); } });
  });

  const seen = new WeakSet<Element>();
  const scan = () => {
    document.querySelectorAll("[data-reveal]:not(.in)").forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
      else { io.observe(el); pending.add(el); }
    });
  };
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  }).observe(document.body, { childList: true, subtree: true });
  scan();
}

export function RevealRoot() {
  React.useEffect(() => { start(); }, []);
  return null;
}

type Kind = "up" | "fade" | "rule" | "lines";
type RevealProps<T extends React.ElementType> = { as?: T; kind?: Kind; delay?: number; className?: string; children?: React.ReactNode } & Omit<React.ComponentPropsWithoutRef<T>, "as" | "children" | "className">;

/** Wrap anything that should arrive when it scrolls into view. */
export function Reveal<T extends React.ElementType = "div">({ as, kind = "up", delay = 0, className, children, style, ...rest }: RevealProps<T> & { style?: React.CSSProperties }) {
  const Tag = (as ?? "div") as React.ElementType;
  return <Tag data-reveal={kind} className={className} style={{ ...style, ["--d" as string]: `${delay}s` }} {...rest}>{children}</Tag>;
}

/** Display type that rises line by line out of a clipped mask. Lines are given, not measured, so it never reflows.
 *  `load` animates from CSS at page load (use it above the fold) instead of waiting for the scroll observer. */
export function Lines({ lines, as: Tag = "span", className, delay = 0, load }: { lines: React.ReactNode[]; as?: React.ElementType; className?: string; delay?: number; load?: boolean }) {
  return (
    <Tag {...(load ? { "data-load": "lines" } : { "data-reveal": "lines" })} className={className} style={{ ["--d" as string]: `${delay}s` }}>
      {lines.map((l, i) => <span key={i} className="line" style={{ ["--i" as string]: i }}><span>{l}</span></span>)}
    </Tag>
  );
}

/** A hairline that draws from left to right. */
export function DrawRule({ className, accent, delay = 0 }: { className?: string; accent?: boolean; delay?: number }) {
  return <div aria-hidden data-reveal="rule" className={`${accent ? "rule-accent" : "rule"} ${className ?? ""}`} style={{ ["--d" as string]: `${delay}s` }} />;
}
