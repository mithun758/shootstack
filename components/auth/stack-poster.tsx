import { CameraSubject } from "@/components/landing/subject";

const LETTERS = ["S", "T", "A", "C", "K"];
const FRONT = new Set([3]);

/** The hero's trick at a smaller scale: STACK behind the camera, with one letter passing in front of it. */
export function StackPoster({ className = "" }: { className?: string }) {
  const layer = (z: number, owns: (i: number) => boolean) => (
    <div aria-hidden className="poster" style={{ zIndex: z }} data-load="clip">
      <div className="poster-in">{LETTERS.map((l, i) => <span key={i} style={{ visibility: owns(i) ? "visible" : "hidden" }}>{l}</span>)}</div>
    </div>
  );
  return (
    <div className={`stack-poster relative isolate overflow-clip bg-stage ${className}`} aria-hidden>
      {layer(1, (i) => !FRONT.has(i))}
      <div className="subject" style={{ zIndex: 2 }} data-load="fade"><div className="subject-in"><CameraSubject /></div></div>
      {layer(3, (i) => FRONT.has(i))}
    </div>
  );
}
