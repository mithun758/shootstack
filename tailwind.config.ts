import type { Config } from "tailwindcss";

const v = (name: string) => `var(--${name})`;

/**
 * Semantic names stay (canvas, ink, line, iris...) so every existing screen picks up the new palette at once;
 * they now all resolve to two colours and one accent. Radius is 0 everywhere except pills. No shadows.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: v("bg"),
        surface: v("bg"),
        elevated: v("bg"),
        sunken: v("bg-stage"),
        line: v("rule"),
        "line-strong": v("rule-strong"),
        ink: v("fg"),
        "ink-2": v("fg-2"),
        "ink-3": v("fg-muted"),
        accent: v("fg-accent"),
        iris: { DEFAULT: v("fg-accent"), hover: v("fg-accent"), pressed: v("fg-accent"), soft: v("bg-stage"), on: v("bg"), text: v("fg-accent") },
        // Old status names, all resolved into the system: active = accent, done = ink, pending = muted.
        mint: v("fg"),
        amber: v("fg-accent"),
        coral: v("fg-accent"),
        sky: v("fg-accent"),
        slate: v("fg-muted"),
      },
      borderRadius: { none: "0", chip: "0", control: "0", card: "0", modal: "0", pill: "999px" },
      fontFamily: {
        heading: ["var(--font-display)"],
        sans: ["var(--font-body)"],
        mono: ["var(--font-mono)"],
      },
      fontSize: {
        xs: ["12px", "16px"],
        sm: ["15px", "22px"],
        base: ["16px", "24px"],
        lg: ["20px", "28px"],
        xl: ["26px", "30px"],
        "2xl": ["36px", "38px"],
        "3xl": ["52px", "52px"],
      },
      boxShadow: { elevated: "none" },
      transitionTimingFunction: { standard: "cubic-bezier(0.16, 1, 0.3, 1)" },
    },
  },
};
export default config;
