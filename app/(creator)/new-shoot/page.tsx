import { redirect } from "next/navigation";

/** The brief now lives at /brief. This address keeps working. */
export default function NewShoot() {
  redirect("/brief");
}
