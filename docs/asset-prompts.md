# Product images for the landing page

The landing page draws its hero camera, and the passport and focus-ring figures, as hairline line drawings, so it never
depends on a missing file. When real photographs exist the hero uses them automatically.

## How to add them

1. Generate the four images below. Save them as PNG in `public/assets/source/` with exactly these names:
   `camera.png`, `lens.png`, `light.png`, `gimbal.png`.
2. Run `pnpm tsx scripts/key-subject.ts` (or `pnpm tsx scripts/key-subject.ts camera` for one).
3. The script writes `public/assets/subjects/<name>.webp`, `<name>.avif` and `manifest.json` (each image's real pixel
   size, used for the `width` and `height` attributes). The hero picks up `camera` on the next build.

## The rules every prompt follows

- The product is strictly neutral in colour: grey, black or silver, with no colour cast.
- Soft directional light falls from the upper left.
- One crisp specular line runs along the product's longest edge.
- The product sits in the right half of the frame.
- Nothing else is in the frame: no floor, no reflection, no shadow on the backdrop, no props.
- No brand logos, text or markings anywhere on the product.
- The backdrop is flat, evenly lit pure chroma green (#00FF00), so the keying step can remove it cleanly.

## Prompts

Replace `<SUBJECT>` with each line below.

> Studio product photograph of a `<SUBJECT>`. Strictly neutral grey, black and silver, with no colour cast. No brand
> logos, text or markings on the product. Soft directional light falls from the upper left, with one crisp specular
> highlight line along its longest edge. The product fills the right half of the frame in a three-quarter view, in
> sharp focus. Flat, evenly lit pure chroma-green (#00FF00) backdrop. Nothing else in the frame: no floor, no
> reflection, no shadow on the backdrop.

| File | `<SUBJECT>` |
|---|---|
| `camera.png` | professional cinema camera body with a prime lens attached |
| `lens.png` | 24 to 70 mm zoom lens, shown in side profile |
| `light.png` | compact LED video light head on a short stand |
| `gimbal.png` | three-axis handheld camera gimbal, without a camera |

## Checking the result

Open the `.webp` over a mid-grey page. The edge should be clean, with no green rim. If a thin green line remains, the
backdrop was not evenly lit: regenerate it rather than tuning the key. `tests/unit/key-subject.test.ts` covers the
algorithm itself (soft ramp, despill, largest region, trim).
