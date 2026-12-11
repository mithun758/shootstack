"use client";
import Image from "next/image";
import { BLUR } from "@/components/ui/gear";
import { ComparisonSlider } from "@/components/ui/gear";
import { SHOT_LABEL, type ShotKey } from "@/lib/domain/handover";

export interface Photo { path: string; url: string | null; shot: string | null }

export function Thumb({ photo, alt, className }: { photo: Photo; alt: string; className?: string }) {
  return photo.url
    ? <Image src={photo.url} alt={alt} fill sizes="(min-width: 768px) 320px, 100vw" placeholder="blur" blurDataURL={BLUR} className={className ?? "object-cover"} />
    : <span className="flex size-full items-center justify-center text-xs text-ink-2">Photo unavailable</span>;
}

/**
 * Before and after for every angle that was photographed both times. Drag the handle to compare.
 * Angles with only one photo are shown on their own, so nothing is hidden.
 */
export function BeforeAfter({ before, after }: { before: Photo[]; after: Photo[] }) {
  const shots = [...new Set([...before, ...after].map((p) => p.shot).filter((s): s is string => !!s))];
  if (shots.length === 0) return <p className="text-sm text-ink-2">No photos were taken.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {shots.map((s) => {
        const b = before.find((p) => p.shot === s), a = after.find((p) => p.shot === s);
        const label = SHOT_LABEL[s as ShotKey] ?? s;
        return (
          <li key={s}>
            <p className="mb-1.5 text-xs font-medium text-ink-2">{label}</p>
            {b && a ? <ComparisonSlider before={<Thumb photo={b} alt={`${label}, before`} />} after={<Thumb photo={a} alt={`${label}, after`} />} />
              : <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-line bg-sunken"><Thumb photo={(b ?? a)!} alt={`${label}, ${b ? "before only" : "after only"}`} /><span className="absolute left-2 top-2 rounded-chip bg-canvas/80 px-2 py-1 text-xs">{b ? "Before only" : "After only"}</span></div>}
          </li>
        );
      })}
    </ul>
  );
}
