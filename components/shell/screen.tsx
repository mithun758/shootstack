import { Lines } from "@/components/motion/reveal";
import { MetaFrame } from "./meta-frame";

/**
 * One pattern for every app screen: a mono strip (step, order code, time), a display title, ruled content, and
 * the pinned metadata frame. It requires its metadata, so a screen cannot ship without it.
 */
export function Screen({ title, titleLines, eyebrow, code, step, total, lede, actions, children }: {
  title: string; titleLines?: string[]; eyebrow: string; code?: string; step?: number; total?: number; lede?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode;
}) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <>
      <MetaFrame code={code} step={step} total={total} />
      <div className="mono mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line pb-3 text-fg-muted">
        <span className="text-accent">{eyebrow}</span>
        {code && <span>{code}</span>}
        {step !== undefined && total !== undefined && <span>STEP {pad(step)} / {pad(total)}</span>}
      </div>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="display-xl" aria-label={title}>
            <Lines lines={titleLines ?? [title]} />
          </h1>
          {lede && <p className="body-copy mt-4 text-ink-2">{lede}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
      {children}
    </>
  );
}
