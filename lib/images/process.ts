
export const MAX_BYTES = 15 * 1024 * 1024;
export const MIN_LONG_EDGE = 1200;

export class ImageError extends Error { constructor(message: string) { super(message); this.name = "ImageError"; } }

export type Kind = "jpeg" | "png" | "webp" | "heic";
/** What the file really is, from its first bytes, never from its name or the type the browser claimed. */
export function sniff(b: Uint8Array): Kind | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  if (b.length > 12 && String.fromCharCode(...b.slice(4, 8)) === "ftyp" && /^(heic|heix|hevc|hevx|mif1|msf1)/.test(String.fromCharCode(...b.slice(8, 12)))) return "heic";
  return null;
}

export interface Processed { w1600: Buffer; w640: Buffer; original: Buffer; originalExt: string; width: number; height: number }

/**
 * Checks an uploaded picture and prepares what we serve. The original is kept as it came (a HEIC is converted to JPEG first,
 * since browsers cannot show HEIC); the two derivatives are the same pixels scaled down, never cropped or recoloured.
 * `crop` is the person's own 4:3 frame on their own photo, as fractions of the image; third-party pictures are never cropped.
 */
export async function processImage(input: Uint8Array, opts: { crop?: { x: number; y: number; w: number; h: number } | null; minEdge?: number } = {}): Promise<Processed> {
  // Loaded only when a picture is actually being processed, so a host where the native image library is missing still serves every page.
  const sharp = (await import("sharp")).default;
  if (input.length > MAX_BYTES) throw new ImageError("That file is over 15 MB");
  const kind = sniff(input);
  if (!kind) throw new ImageError("Use a JPEG, PNG, WebP or HEIC photo");
  let buf: Buffer = Buffer.from(input);
  let ext = kind === "jpeg" ? "jpg" : kind;
  if (kind === "heic") {
    const { default: convert } = await import("heic-convert");
    buf = Buffer.from(await convert({ buffer: buf as never, format: "JPEG", quality: 0.92 }));
    ext = "jpg";
  }
  let img = sharp(buf, { failOn: "error" }).rotate(); // honour the camera's rotation
  const meta = await img.metadata().catch(() => { throw new ImageError("That file could not be read as a photo"); });
  if (!meta.width || !meta.height) throw new ImageError("That file could not be read as a photo");
  if (opts.crop) {
    const c = opts.crop;
    const rotated = await img.toBuffer({ resolveWithObject: true });
    const W = rotated.info.width, H = rotated.info.height;
    const left = Math.max(0, Math.round(c.x * W)), top = Math.max(0, Math.round(c.y * H));
    const width = Math.min(W - left, Math.round(c.w * W)), height = Math.min(H - top, Math.round(c.h * H));
    if (width < 1 || height < 1) throw new ImageError("The crop is outside the photo");
    img = sharp(rotated.data).extract({ left, top, width, height });
  }
  const done = await img.toBuffer({ resolveWithObject: true });
  const { width, height } = done.info;
  const minEdge = opts.minEdge ?? MIN_LONG_EDGE;
  if (Math.max(width, height) < minEdge) throw new ImageError(`Use a larger photo: the long edge must be at least ${minEdge} px (this one is ${Math.max(width, height)})`);
  const resize = (n: number) => sharp(done.data).resize({ width: n, height: n, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const originalOut = opts.crop || kind === "heic" ? await sharp(done.data).jpeg({ quality: 95 }).toBuffer() : buf;
  return { w1600: await resize(1600), w640: await resize(640), original: originalOut, originalExt: opts.crop || kind === "heic" ? "jpg" : ext, width, height };
}
