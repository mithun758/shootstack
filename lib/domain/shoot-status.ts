/** What the creator sees for a shoot, derived from its brief and booking. Colour is always paired with a label. */
export function shootStatus(booking?: { status: string } | null): string {
  if (!booking) return "BUILDING";
  switch (booking.status) {
    case "DRAFT": return "KIT_READY";
    case "PENDING_APPROVAL": return "REQUESTED";
    case "APPROVED": return "AWAITING_PAYMENT";
    case "FUNDED": return "FUNDED";
    case "REJECTED": return "REJECTED";
    case "CANCELLED": return "CANCELLED";
    default: return "OUT";
  }
}
