/**
 * Chroma-key a product shot against a green backdrop. Pure: it works on an RGBA buffer, so it can be tested without
 * images. The steps, in order:
 *   1. alpha = 1 - smoothstep(0.10, 0.30, (G - max(R, B)) / G)      how green is this pixel, relative to its own green
 *   2. despill: where G leads, clamp G down to max(R, B)            so no green fringe survives on the edge
 *   3. keep only the largest connected region of the subject        so crumbs and backdrop noise vanish
 *   4. trim to the alpha bounding box
 */
export interface Rgba { data: Uint8ClampedArray | Uint8Array | Buffer; width: number; height: number }

const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function key({ data, width, height }: Rgba): Rgba {
  const n = width * height;
  const out = new Uint8ClampedArray(n * 4);
  const alpha = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const greenness = g > 0 ? (g - Math.max(r, b)) / g : 0;
    alpha[i] = 1 - smoothstep(0.1, 0.3, greenness);
    out[i * 4] = r; out[i * 4 + 2] = b;
    out[i * 4 + 1] = g > Math.max(r, b) ? Math.max(r, b) : g; // despill
  }

  // Largest connected region of solid pixels (4-connected, iterative so a big image cannot overflow the stack).
  const label = new Int32Array(n);
  let best = 0, bestSize = 0, next = 0;
  const stack = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (label[s] || alpha[s] < 0.5) continue;
    next++; let size = 0, top = 0; stack[top++] = s; label[s] = next;
    while (top) {
      const p = stack[--top]; size++;
      const x = p % width, y = (p - x) / width;
      if (x > 0 && !label[p - 1] && alpha[p - 1] >= 0.5) { label[p - 1] = next; stack[top++] = p - 1; }
      if (x < width - 1 && !label[p + 1] && alpha[p + 1] >= 0.5) { label[p + 1] = next; stack[top++] = p + 1; }
      if (y > 0 && !label[p - width] && alpha[p - width] >= 0.5) { label[p - width] = next; stack[top++] = p - width; }
      if (y < height - 1 && !label[p + width] && alpha[p + width] >= 0.5) { label[p + width] = next; stack[top++] = p + width; }
    }
    if (size > bestSize) { bestSize = size; best = next; }
  }

  // Soft edge pixels (alpha between 0 and 0.5) survive only next to the kept region: grow it by 2 px.
  const keep = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (label[i] === best && best) keep[i] = 1;
  for (let pass = 0; pass < 2; pass++) {
    const grown = keep.slice();
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (keep[p] || alpha[p] <= 0) continue;
      if ((x > 0 && keep[p - 1]) || (x < width - 1 && keep[p + 1]) || (y > 0 && keep[p - width]) || (y < height - 1 && keep[p + width])) grown[p] = 1;
    }
    keep.set(grown);
  }

  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let i = 0; i < n; i++) {
    const a = keep[i] ? alpha[i] : 0;
    out[i * 4 + 3] = Math.round(a * 255);
    if (a > 0.02) { const x = i % width, y = (i - x) / width; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return { data: new Uint8ClampedArray(4), width: 1, height: 1 };

  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const trimmed = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) trimmed.set(out.subarray(((y + y0) * width + x0) * 4, ((y + y0) * width + x0 + w) * 4), y * w * 4);
  return { data: trimmed, width: w, height: h };
}
