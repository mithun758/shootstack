/** Writes docs/gear-image-prompts.md from lib/gear-models.ts, so the prompts and the keys can never disagree. */
import { writeFileSync } from "node:fs";
import { GEAR_MODELS } from "../lib/gear-models";
import { CATALOGUE } from "../prisma/demo-world";
import { gearModelFor } from "../lib/gear-models";

const rows = GEAR_MODELS.map((m) => {
  const items = CATALOGUE.filter((c) => gearModelFor(c[0])?.key === m.key).map((c) => c[0]);
  return { m, items };
});

const md = `# Gear images: prompts

${GEAR_MODELS.length} images cover all ${CATALOGUE.length} items in the demo catalogue. Product shots carry no logos or markings, so each stands for every
model that looks alike. Generate each one, save it as PNG, then run \`pnpm gear:key\`.

## Save them as

\`public/assets/source/gear/<key>.png\`  (for example \`public/assets/source/gear/lens-prime.png\`)

\`pnpm gear:key\` removes the green, trims the image, and writes \`public/assets/gear/<key>-1600.webp|avif\` and \`-640.webp|avif\`
plus \`lib/gear-images.json\` (each file's real pixel size). Until a key has an image, the app draws a hairline line drawing of that kind of gear, so
nothing is ever empty. Do not use images from the web, manufacturers or retailers.

## The rules every prompt follows

- Photoreal studio product photograph against a flat, evenly lit pure chroma-green (#00FF00) backdrop.
- The product is strictly neutral in colour: grey, black or silver, no colour cast.
- Soft directional light falls from the upper left. One crisp specular line runs along the longest edge.
- Three-quarter view, with the product in the right half of the frame, in sharp focus.
- Nothing else in the frame: no floor, no reflection, no shadow on the backdrop, no props, no hands.
- No brand logos, text, serial numbers or markings anywhere on the product.

## The prompt

Replace \`<SUBJECT>\` with the line in the table.

> Photoreal studio product photograph of a <SUBJECT>. Strictly neutral grey, black and silver, with no colour cast.
> No brand logos, text or markings on the product. Soft directional light falls from the upper left, with one crisp
> specular highlight line along its longest edge. Three-quarter view, the product fills the right half of the frame,
> sharp focus. Flat, evenly lit pure chroma-green (#00FF00) backdrop. Nothing else in the frame: no floor, no reflection,
> no shadow on the backdrop.

## The ${GEAR_MODELS.length} images

${rows.map(({ m, items }, i) => `### ${i + 1}. \`${m.key}\`

- **File:** \`public/assets/source/gear/${m.key}.png\`
- **<SUBJECT>:** ${m.subject}
- **Stands for:** ${items.join(", ")}
`).join("\n")}
`;
writeFileSync("docs/gear-image-prompts.md", md);
console.log(`wrote docs/gear-image-prompts.md (${GEAR_MODELS.length} prompts, ${CATALOGUE.length} items covered)`);
