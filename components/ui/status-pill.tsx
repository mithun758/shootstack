"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertTriangle, Archive, CheckCircle2, Clock, Hammer, PackageCheck, Truck, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration } from "@/components/motion/presets";

export type Tone = "mint" | "amber" | "coral" | "sky" | "slate";

export const STATUS: Record<string, { tone: Tone; label: string; icon: LucideIcon }> = {
  RELEASED: { tone: "mint", label: "Released", icon: CheckCircle2 },
  OK: { tone: "mint", label: "OK", icon: CheckCircle2 },
  AVAILABLE: { tone: "mint", label: "Available", icon: CheckCircle2 },
  PAID: { tone: "mint", label: "Paid", icon: CheckCircle2 },
  HELD: { tone: "amber", label: "Held", icon: Clock },
  PENDING: { tone: "amber", label: "Pending", icon: Clock },
  DUE_TODAY: { tone: "amber", label: "Due today", icon: Clock },
  DAMAGED: { tone: "coral", label: "Damaged", icon: AlertTriangle },
  OVERDUE: { tone: "coral", label: "Overdue", icon: AlertTriangle },
  REJECTED: { tone: "coral", label: "Rejected", icon: XCircle },
  OUT: { tone: "sky", label: "Out on shoot", icon: Truck },
  UNDER_REPAIR: { tone: "slate", label: "Under repair", icon: Hammer },
  RETIRED: { tone: "slate", label: "Retired", icon: Archive },
  CONFLICT: { tone: "coral", label: "Not free", icon: AlertTriangle },
  BUILDING: { tone: "amber", label: "Building kit", icon: Clock },
  KIT_READY: { tone: "sky", label: "Kit ready", icon: PackageCheck },
  REQUESTED: { tone: "amber", label: "Waiting for house", icon: Clock },
  APPROVED: { tone: "mint", label: "Approved", icon: CheckCircle2 },
  CANCELLED: { tone: "slate", label: "Cancelled", icon: XCircle },
  UNDER_REVIEW: { tone: "amber", label: "Under review", icon: Clock },
  VERIFIED: { tone: "mint", label: "Verified", icon: CheckCircle2 },
  AWAITING_PAYMENT: { tone: "amber", label: "Awaiting payment", icon: Clock },
  INSPECTING: { tone: "sky", label: "Being checked", icon: Clock },
  SETTLED: { tone: "mint", label: "Settled", icon: CheckCircle2 },
  READY: { tone: "mint", label: "Ready to release", icon: CheckCircle2 },
  CONCERN_OPEN: { tone: "coral", label: "Concern open", icon: AlertTriangle },
  RESPONDED: { tone: "sky", label: "Creator responded", icon: Clock },
  REFUND_PENDING: { tone: "amber", label: "Refund pending", icon: Clock },
  FUNDED: { tone: "mint", label: "Funded", icon: CheckCircle2 },
  PARTIALLY_DEDUCTED: { tone: "coral", label: "Partly deducted", icon: AlertTriangle },
  FULLY_DEDUCTED: { tone: "coral", label: "Fully deducted", icon: AlertTriangle },
};

/** Colour never stands alone: every pill has an icon and a label. */
export function StatusPill({ status, className }: { status: keyof typeof STATUS | string; className?: string }) {
  const calm = useReducedMotion();
  const s = STATUS[status] ?? { tone: "slate" as Tone, label: status, icon: Clock };
  const Icon = s.icon;
  return (
    <span className={cn("relative inline-flex h-6 items-center", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={status}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: calm ? duration.reduced : duration.quick }}
          className="inline-flex items-center gap-1.5 rounded-chip px-2 py-1 text-xs font-medium"
          style={{ color: `var(--${s.tone})`, background: `color-mix(in srgb, var(--${s.tone}) 14%, transparent)` }}
        >
          <Icon size={14} strokeWidth={1.5} aria-hidden />
          {s.label}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
