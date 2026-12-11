"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease, hoverLift, press } from "@/components/motion/presets";
import { Odometer } from "./odometer";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary: "bg-iris text-iris-on hover:bg-iris-hover active:bg-iris-pressed",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-elevated",
  ghost: "text-ink-2 hover:bg-elevated hover:text-ink",
  danger: "border border-coral text-coral hover:bg-[color-mix(in_srgb,var(--coral)_12%,transparent)]",
};

export interface ButtonProps extends Omit<React.ComponentProps<typeof motion.button>, "children"> {
  variant?: Variant;
  loading?: boolean;
  children?: React.ReactNode;
  /** Scan Mode uses 56 px targets. */
  size?: "md" | "lg";
}

/** Hover lifts 1 px, press scales to 0.98, loading shows a bottom sweep and never changes width. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", loading, disabled, size = "md", className, children, ...rest }, ref,
) {
  const inert = disabled || loading;
  const calm = useReducedMotion();
  return (
    <motion.button
      ref={ref}
      whileHover={inert ? undefined : hoverLift}
      whileTap={inert ? undefined : press}
      aria-busy={loading || undefined}
      disabled={disabled}
      onClick={loading ? undefined : rest.onClick}
      {...rest}
      className={cn(
        "relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-control px-4 text-sm font-semibold",
        "transition-colors duration-[var(--dur-quick)] disabled:cursor-not-allowed disabled:opacity-45",
        size === "lg" ? "min-h-14 text-base" : "min-h-11",
        styles[variant], className,
      )}
    >
      {/* Keeps layout stable: label stays in flow, only its opacity changes while loading. */}
      <span className={cn("inline-flex items-center gap-2 transition-opacity", loading && "opacity-100")}>{children}</span>
      {loading && (
        <motion.span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-current"
          initial={calm ? { opacity: 0 } : { scaleX: 0.2, x: "-100%" }}
          animate={calm ? { opacity: 0.7, scaleX: 1 } : { scaleX: 0.5, x: "200%" }}
          transition={calm ? { duration: duration.reduced } : { duration: 1.1, ease: ease.standard, repeat: Infinity }}
        />
      )}
    </motion.button>
  );
});

/** Primary button that shows the amount it will move, rolling when the total changes. */
export function MoneyButton({ label, paise, ...rest }: { label: string; paise: number } & Omit<ButtonProps, "children">) {
  return (
    <Button variant="primary" {...rest}>
      <span>{label}</span>
      <span className="rounded-chip bg-white/15 px-2 py-0.5"><Odometer paise={paise} /></span>
    </Button>
  );
}

export { duration };
