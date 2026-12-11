/**
 * Every duration and curve in the app. Two tiers on one curve:
 *  - reveal tier: screen and landing entrances, 0.85 to 1.25 s, line by line, rules drawing, figures rolling;
 *  - interaction tier: controls, 160 to 280 ms. Press scales to 0.98. Hover tints colour, never opacity.
 * Only transform, clip-path and colour animate. CSS twins of these live in styles/tokens.css.
 */
export const EASE = [0.16, 1, 0.3, 1] as const;
export const EASE_CSS = "cubic-bezier(0.16, 1, 0.3, 1)";

export const duration = {
  /** interaction tier */
  quick: 0.16,
  base: 0.22,
  slow: 0.28,
  /** reveal tier */
  reveal: 1.05,
  revealShort: 0.85,
  revealLong: 1.25,
  /** reduced motion: a short fade and nothing else */
  reduced: 0.12,
  /** kept for older call sites; same curve, interaction speed */
  instant: 0.16,
  cinematic: 1.05,
  ring: 1.05,
} as const;

export const ease = { standard: EASE, exit: EASE } as const;

/** No bounce: one tween on the house curve. Name kept so older call sites keep working. */
export const spring = { duration: duration.slow, ease: EASE } as const;

export const stagger = {
  /** 40 ms per item, capped at 8 items. */
  list: (index: number) => Math.min(index, 7) * 0.04,
  deal: (index: number) => Math.min(index, 7) * 0.06,
};

export const press = { scale: 0.98 } as const;
/** Hover tints colour in CSS; nothing moves. */
export const hoverLift = {} as const;

export const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 4 },
} as const;

export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
} as const;

/** The single observer's settings. */
export const REVEAL_OBSERVER = { rootMargin: "0px 0px -12% 0px", threshold: 0.08 } as const;
