export type Kyc = "PENDING" | "ACTIVE" | "REJECTED";

/** Booking eligibility depends on KYC alone. Suspension is handled at sign-in. */
export function bookingEligibility(kyc: Kyc | null | undefined): { ok: true } | { ok: false; message: string } {
  if (kyc === "ACTIVE") return { ok: true };
  if (kyc === "REJECTED") return { ok: false, message: "We could not verify your account. Contact us and we will help." };
  return { ok: false, message: "Your account is under review. You can book once we have checked your ID." };
}
