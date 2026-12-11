import { IST } from "./time";

/** Whole years between dob and `now`, using the Asia/Kolkata calendar date. */
export function ageInYears(dob: Date, now: Date = new Date()): number {
  const d = IST.parts(dob);
  const n = IST.parts(now);
  let age = n.year - d.year;
  if (n.month < d.month || (n.month === d.month && n.day < d.day)) age -= 1;
  return age;
}

export function isAdult(dob: Date, now: Date = new Date()): boolean {
  return ageInYears(dob, now) >= 18;
}
