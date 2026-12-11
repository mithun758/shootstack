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

const GEAR_SRC = process.env.KEY_GEAR_SRC ?? "public/assets/source/gear";
const GEAR_OUT = process.env.KEY_GEAR_OUT ?? "public/assets/gear";
const GEAR_MANIFEST = process.env.KEY_GEAR_MANIFEST ?? "lib/gear-images.json";
const GEAR_WIDTHS = [1600, 640] as const;

/**
 * pnpm gear:key. Every PNG in public/assets/source/gear/ becomes a keyed product shot at 1600 and 640 px wide, as WebP and
 * AVIF, and lib/gear-images.json records each file's real pixel size so the page can set width and height.
 */
async function gearBatch() {
  if (!existsSync(GEAR_SRC)) { console.error(`No ${GEAR_SRC} folder. Save the generated PNGs there, named <key>.png (see docs/gear-image-prompts.md).`); process.exit(1); }
  const files = readdirSync(GEAR_SRC).filter((f) => f.endsWith(".png"));
  if (!files.length) { console.error(`No PNG files in ${GEAR_SRC}`); process.exit(1); }
  mkdirSync(GEAR_OUT, { recursive: true });
  const manifest: Record<string, { full: { width: number; height: number }; small: { width: number; height: number } }> = existsSync(GEAR_MANIFEST) ? JSON.parse(readFileSync(GEAR_MANIFEST, "utf8")) : {};
  for (const f of files) {
    const k = parse(f).name;
    const { data, info } = await sharp(join(GEAR_SRC, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const keyed = key({ data, width: info.width, height: info.height });
    const base = Buffer.from(keyed.data.buffer, keyed.data.byteOffset, keyed.data.byteLength);
    const sizes: Record<number, { width: number; height: number }> = {};
    for (const w of GEAR_WIDTHS) {
      const img = () => sharp(base, { raw: { width: keyed.width, height: keyed.height, channels: 4 } }).resize({ width: w, withoutEnlargement: true });
      await img().webp({ quality: 88, alphaQuality: 100 }).toFile(join(GEAR_OUT, `${k}-${w}.webp`));
      await img().avif({ quality: 58 }).toFile(join(GEAR_OUT, `${k}-${w}.avif`));
      const m = await sharp(join(GEAR_OUT, `${k}-${w}.webp`)).metadata();
      sizes[w] = { width: m.width!, height: m.height! };
    }
    manifest[k] = { full: sizes[1600], small: sizes[640] };
    console.log(`${k}: ${info.width}x${info.height} -> ${sizes[1600].width}x${sizes[1600].height}, ${sizes[640].width}x${sizes[640].height}`);
  }
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(GEAR_MANIFEST, JSON.stringify(sorted, null, 2) + "\n");
}

async function main() {
  if (process.argv[2] === "--gear") return gearBatch();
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
