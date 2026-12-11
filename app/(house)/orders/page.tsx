import { redirect } from "next/navigation";

/** The house's home. The orders screen itself arrives with the admin stage; until then this is the inbox. */
export default function Orders() {
  redirect("/inbox");
}
