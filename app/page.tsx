import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/roles";

export default async function Index() {
  const user = await getSession();
  redirect(user ? ROLE_HOME[user.role] : "/login");
}
