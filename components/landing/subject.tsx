import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CameraSvg } from "./svg/camera";

type Manifest = Record<string, { width: number; height: number }>;

/**
 * The hero product. Uses the keyed photograph when scripts/key-subject.ts has produced one, with its real pixel
 * size; until then it is the hairline line drawing, so the page never depends on a missing file.
 */
export function CameraSubject({ className }: { className?: string }) {
  const dir = join(process.cwd(), "public/assets/subjects");
  const manifestPath = join(dir, "manifest.json");
  const manifest: Manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
  const m = manifest.camera;
  if (m && existsSync(join(dir, "camera.webp"))) {
    return (
      <picture>
        <source srcSet="/assets/subjects/camera.avif" type="image/avif" />
        <img src="/assets/subjects/camera.webp" width={m.width} height={m.height} alt="A cinema camera with a lens" fetchPriority="high" decoding="async" className={className} style={{ height: "auto" }} />
      </picture>
    );
  }
  return <CameraSvg className={className} />;
}
