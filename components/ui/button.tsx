"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Odometer } from "./odometer";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const base = "group relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-pill border px-6 font-mono text-[11px] font-medium uppercase tracking-[0.14em] transition-[background-color,color,border-color,transform] duration-[220ms] ease-[var(--ease)] active:scale-[0.98] disabled:cursor-not-allowed";
const styles: Record<Variant, string> = {
  // Ink fill, ground text. On hover the fill eases to the accent.
  primary: "border-transparent bg-ink text-canvas hover:bg-accent disabled:bg-sunken disabled:text-ink-3 disabled:hover:bg-sunken",
  secondary: "border-ink bg-transparent text-ink hover:border-accent hover:text-accent disabled:border-line-strong disabled:text-ink-3 disabled:hover:border-line-strong disabled:hover:text-ink-3",
  ghost: "border-transparent bg-transparent px-3 text-ink-2 hover:text-accent disabled:text-ink-3",
  danger: "border-accent bg-transparent text-accent hover:border-ink hover:text-ink disabled:border-line-strong disabled:text-ink-3",
};
const sizes = { md: "min-h-11", lg: "min-h-14 px-8" } as const;

export function pillClass(variant: Variant = "secondary", size: "md" | "lg" = "md", className?: string) {
  return cn(base, styles[variant], sizes[size], className);
}

export interface ButtonProps extends Omit<React.ComponentPropsWithoutRef<"button">, "children"> {
  variant?: Variant;
  loading?: boolean;
  children?: React.ReactNode;
  /** Scan work uses 56 px targets. */
  size?: "md" | "lg";
  /** Pills slide in an arrow on hover. Off for compact controls. */
  arrow?: boolean;
}

/** Press scales to 0.98, hover tints colour, loading draws a 1px accent trace and never changes width. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", loading, disabled, size = "md", arrow = true, className, children, onClick, type = "button", ...rest }, ref,
) {
  const inert = disabled || loading;
  return (
    <button ref={ref} type={type} aria-busy={loading || undefined} disabled={disabled} onClick={loading ? undefined : onClick}
      className={pillClass(variant, size, cn(loading && "cursor-progress", className))} {...rest}>
      <span className="pill-label inline-flex items-center gap-2">{children}</span>
      {arrow && variant !== "ghost" && !inert && <ArrowRight aria-hidden size={14} strokeWidth={1.5} className="pill-arrow" />}
      {loading && <span aria-hidden className="pill-trace" />}
    </button>
  );
});

/** The same pill as a link. */
export function PillLink({ variant = "secondary", size = "md", arrow = true, className, children, ...rest }: Omit<React.ComponentProps<typeof Link>, "children"> & { variant?: Variant; size?: "md" | "lg"; arrow?: boolean; children: React.ReactNode }) {
  return (
    <Link className={pillClass(variant, size, className)} {...rest}>
      <span className="pill-label inline-flex items-center gap-2">{children}</span>
      {arrow && variant !== "ghost" && <ArrowRight aria-hidden size={14} strokeWidth={1.5} className="pill-arrow" />}
    </Link>
  );
}
export { PillLink as Pill };

/** Primary pill that shows the amount it will move, rolling when the total changes. */
export function MoneyButton({ label, paise, ...rest }: { label: string; paise: number } & Omit<ButtonProps, "children">) {
  return (
    <Button variant="primary" {...rest}>
      <span>{label}</span>
      <Odometer paise={paise} className="text-[13px] font-medium tracking-normal" />
    </Button>
  );
}
