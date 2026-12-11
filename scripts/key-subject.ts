/**
 * Turns the chroma-green product shots in public/assets/source/ into transparent cut-outs.
 *   tsx scripts/key-subject.ts            every source PNG
 *   tsx scripts/key-subject.ts camera     one of them
 * Writes public/assets/subjects/<name>.webp and .avif, and manifest.json with each file's real pixel size, which the
 * page uses for the width and height attributes. The prompts for the four sources are in docs/asset-prompts.md.
 */
import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, parse } from "node:path";
import { key } from "./key-subject-core";

const SRC = process.env.KEY_SRC ?? "public/assets/source";
const OUT = process.env.KEY_OUT ?? "public/assets/subjects";

async function main() {
  if (!existsSync(SRC)) { console.error(`No ${SRC} folder. Add camera.png, lens.png, light.png and gimbal.png (see docs/asset-prompts.md).`); process.exit(1); }
  mkdirSync(OUT, { recursive: true });
  const only = process.argv[2];
  const files = readdirSync(SRC).filter((f) => f.endsWith(".png") && (!only || parse(f).name === only));
  if (!files.length) { console.error(only ? `${SRC}/${only}.png not found` : `No PNG files in ${SRC}`); process.exit(1); }

  const manifestPath = join(OUT, "manifest.json");
  const manifest: Record<string, { width: number; height: number }> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
  for (const f of files) {
    const name = parse(f).name;
    const { data, info } = await sharp(join(SRC, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const keyed = key({ data, width: info.width, height: info.height });
    const png = () => sharp(Buffer.from(keyed.data.buffer, keyed.data.byteOffset, keyed.data.byteLength), { raw: { width: keyed.width, height: keyed.height, channels: 4 } });
    await png().webp({ quality: 90, alphaQuality: 100 }).toFile(join(OUT, `${name}.webp`));
    await png().avif({ quality: 60 }).toFile(join(OUT, `${name}.avif`));
    manifest[name] = { width: keyed.width, height: keyed.height };
    console.log(`${name}: ${info.width}x${info.height} -> ${keyed.width}x${keyed.height}`);
  }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
main();
