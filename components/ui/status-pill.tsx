import { cn } from "@/lib/utils";
import { Dot } from "./mono";

type Kind = "active" | "done" | "pending";
/** Status is a mono word with a dot. Active is the accent, done is ink, pending is muted. Alerts add the word, never red. */
export const STATUS: Record<string, { kind: Kind; label: string }> = {
  RELEASED: { kind: "done", label: "Released" },
  OK: { kind: "done", label: "OK" },
  AVAILABLE: { kind: "done", label: "Free" },
  PAID: { kind: "done", label: "Paid" },
  HELD: { kind: "active", label: "Held" },
  PENDING: { kind: "pending", label: "Pending" },
  DUE_TODAY: { kind: "active", label: "Due today" },
  DAMAGED: { kind: "active", label: "Damage" },
  OVERDUE: { kind: "active", label: "Overdue" },
  REJECTED: { kind: "pending", label: "Rejected" },
  OUT: { kind: "active", label: "Out on shoot" },
  UNDER_REPAIR: { kind: "pending", label: "Under repair" },
  RETIRED: { kind: "pending", label: "Retired" },
  CONFLICT: { kind: "active", label: "Clash" },
  BUILDING: { kind: "pending", label: "Building kit" },
  KIT_READY: { kind: "active", label: "Kit ready" },
  REQUESTED: { kind: "pending", label: "Waiting for house" },
  APPROVED: { kind: "active", label: "Approved" },
  CANCELLED: { kind: "pending", label: "Cancelled" },
  UNDER_REVIEW: { kind: "pending", label: "Under review" },
  VERIFIED: { kind: "done", label: "Verified" },
  AWAITING_PAYMENT: { kind: "pending", label: "Awaiting payment" },
  INSPECTING: { kind: "active", label: "Being checked" },
  SETTLED: { kind: "done", label: "Settled" },
  READY: { kind: "active", label: "Ready to release" },
  CONCERN_OPEN: { kind: "active", label: "Concern open" },
  RESPONDED: { kind: "active", label: "Renter responded" },
  REFUND_PENDING: { kind: "pending", label: "Refund pending" },
  FUNDED: { kind: "done", label: "Funded" },
  PARTIALLY_DEDUCTED: { kind: "active", label: "Partly deducted" },
  FULLY_DEDUCTED: { kind: "active", label: "Fully deducted" },
};

export function StatusLabel({ status, className }: { status: keyof typeof STATUS | string; className?: string }) {
  const s = STATUS[status] ?? { kind: "pending" as Kind, label: status.replaceAll("_", " ").toLowerCase() };
  return (
    <span className={cn("mono inline-flex items-center gap-2 whitespace-nowrap", s.kind === "active" ? "text-accent" : s.kind === "pending" ? "text-fg-muted" : "text-ink", className)}>
      <Dot kind={s.kind} />
      {s.label}
    </span>
  );
}
/** The name the screens already import. */
export const StatusPill = StatusLabel;
