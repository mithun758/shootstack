import { cn } from "@/lib/utils";

/** A ruled list. No cards: structure is hairlines, alignment and whitespace. */
export function HairList({ className, ...rest }: React.HTMLAttributes<HTMLUListElement>) {
  return <ul className={cn("border-t border-line", className)} {...rest} />;
}

/** Mono label on the left, plain description, mono value aligned right. */
export function HairRow({ label, value, children, className, as: Tag = "li" }: { label?: React.ReactNode; value?: React.ReactNode; children?: React.ReactNode; className?: string; as?: React.ElementType }) {
  return (
    <Tag className={cn("grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-line py-3", !label && "grid-cols-[minmax(0,1fr)_auto]", className)}>
      {label !== undefined && <span className="mono text-fg-muted">{label}</span>}
      <span className="min-w-0">{children}</span>
      {value !== undefined && <span className="mono tnum text-right text-ink">{value}</span>}
    </Tag>
  );
}
