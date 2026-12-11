import { cn } from "@/lib/utils";

/** Plex Mono, 11px, uppercase, wide tracking. The voice of every label, code and value. */
export function MonoLabel({ as: Tag = "span", muted, accent, className, ...rest }: { as?: React.ElementType; muted?: boolean; accent?: boolean } & React.HTMLAttributes<HTMLElement>) {
  return <Tag className={cn("mono", muted && "text-fg-muted", accent && "text-accent", className)} {...rest} />;
}

/** A dot that carries a status. Never colour alone: always beside a word. */
export function Dot({ kind = "done", className }: { kind?: "active" | "done" | "pending"; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-[7px] shrink-0 rounded-pill border", kind === "active" && "border-accent bg-accent", kind === "done" && "border-ink bg-ink", kind === "pending" && "border-fg-muted bg-transparent", className)} />;
}
