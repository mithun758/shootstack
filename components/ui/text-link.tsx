import Link from "next/link";
import { cn } from "@/lib/utils";

/** Mono text link whose underline draws from the left on hover and focus. */
export function TextLink({ className, ...rest }: React.ComponentProps<typeof Link>) {
  return <Link className={cn("link-draw mono inline-block min-h-6 text-ink", className)} {...rest} />;
}
/** The same look on a button, for actions that are not navigation (Swap, Undo). */
export function TextButton({ className, type = "button", ...rest }: React.ComponentProps<"button">) {
  return <button type={type} className={cn("link-draw mono inline-flex min-h-11 items-center text-ink", className)} {...rest} />;
}
