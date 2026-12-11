import type { Config } from "tailwindcss";

const v = (name: string) => `var(--${name})`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: v("bg-base"),
        surface: v("bg-surface"),
        elevated: v("bg-elevated"),
        sunken: v("bg-sunken"),
        line: v("border-subtle"),
        "line-strong": v("border-strong"),
        ink: v("text-primary"),
        "ink-2": v("text-secondary"),
        "ink-3": v("text-tertiary"),
        iris: {
          DEFAULT: v("primary"),
          hover: v("primary-hover"),
          pressed: v("primary-pressed"),
          soft: v("primary-soft"),
          on: v("on-primary"),
          text: v("primary-text"),
        },
        mint: v("mint"),
        amber: v("amber"),
        coral: v("coral"),
        sky: v("sky"),
        slate: v("slate"),
      },
      borderRadius: {
        chip: v("radius-chip"),
        control: v("radius-control"),
        card: v("radius-card"),
        modal: v("radius-modal"),
      },
      fontFamily: {
        heading: ["var(--font-heading)"],
        sans: ["var(--font-inter)"],
        mono: ["var(--font-mono)"],
      },
      fontSize: {
        xs: ["12px", "16px"],
        sm: ["14px", "20px"],
        base: ["16px", "24px"],
        lg: ["20px", "28px"],
        xl: ["24px", "32px"],
        "2xl": ["32px", "40px"],
        "3xl": ["48px", "56px"],
      },
      boxShadow: { elevated: v("shadow-elevated") },
      transitionTimingFunction: { standard: "cubic-bezier(0.2, 0, 0, 1)" },
    },
  },
};
export default config;
