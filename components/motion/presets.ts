/** Every duration, easing and spring in the app. Nothing else may be used. */
export const duration = {
  instant: 0.08,
  quick: 0.14,
  base: 0.22,
  slow: 0.36,
  cinematic: 0.7,
  ring: 0.9,
  reduced: 0.12,
} as const;

export const ease = {
  standard: [0.2, 0, 0, 1],
  exit: [0.4, 0, 1, 1],
} as const;

export const spring = { type: "spring", stiffness: 380, damping: 30 } as const;

export const stagger = {
  /** 30 ms per item, capped at 8 items. */
  list: (index: number) => Math.min(index, 7) * 0.03,
  /** Kit Reveal cards dealt 60 ms apart. */
  deal: (index: number) => Math.min(index, 7) * 0.06,
};

export const press = { scale: 0.98 } as const;
export const hoverLift = { y: -1 } as const;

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
