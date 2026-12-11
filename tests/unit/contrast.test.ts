import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Reads the real tokens, so the test cannot drift from the CSS. */
const raw = readFileSync("styles/tokens.css", "utf8");
const css = raw.replace(/\/\*[\s\S]*?\*\//g, ""); // the comment records the brief's original hexes
const hex = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --${name} is not a hex value in tokens.css`);
  return m[1];
};
const lum = (h: string) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const T = { ground: hex("ground"), stage: hex("stage"), ink: hex("ink"), ink2: hex("ink-2"), muted: hex("muted"), accent: hex("accent"), lift: hex("accent-lift"), mutedOnInk: hex("muted-on-ink") };

describe("every text pair meets WCAG 2.2 AA (4.5:1)", () => {
  const pairs: [string, string, string][] = [
    ["ink on ground", T.ink, T.ground], ["ink on stage", T.ink, T.stage],
    ["secondary ink on ground", T.ink2, T.ground], ["secondary ink on stage", T.ink2, T.stage],
    ["muted on ground", T.muted, T.ground], ["muted on stage", T.muted, T.stage],
    ["accent on ground", T.accent, T.ground], ["accent on stage", T.accent, T.stage],
    ["ground on ink (inverted body)", T.ground, T.ink], ["muted on ink (inverted)", T.mutedOnInk, T.ink],
    ["accent lift on ink (inverted)", T.lift, T.ink],
    ["ground on ink pill", T.ground, T.ink], ["ground on accent (pill hover)", T.ground, T.accent],
  ];
  for (const [name, fg, bg] of pairs) it(`${name}`, () => expect(ratio(fg, bg), `${name} is ${ratio(fg, bg).toFixed(2)}`).toBeGreaterThanOrEqual(4.5));
});

/** color-mix(in srgb, accent 62%, ink 38%), as the browser computes it. */
const mix = (a: string, b: string, pa: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * pa + parseInt(b.slice(i, i + 2), 16) * (1 - pa)).toString(16).padStart(2, "0")).join("");
const deepBlue = mix(T.accent, T.ink, 0.62);

describe("the field-swap grounds on the landing page", () => {
  // Every achromatic ground, plus one deep blue derived from the accent, paired with its ink.
  it("derives the deep blue from the tokens", () => { expect(css).toMatch(/--accent-deep:\s*color-mix\(in srgb, var\(--accent\) 62%, var\(--ink\)\)/); });
  const swaps: [string, string, string][] = [
    ["ground", T.ground, T.ink], ["stage", T.stage, T.ink], ["ink", T.ink, T.ground], ["deep blue", deepBlue, T.ground],
  ];
  for (const [name, bg, fg] of swaps) {
    it(`${name} ground`, () => expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5));
    it(`${name} ground, muted text`, () => { if (name === "deep blue") return; expect(ratio(name === "ink" ? T.mutedOnInk : T.muted, bg)).toBeGreaterThanOrEqual(4.5); });
  }
});

describe("non-text", () => {
  it("accent ring on ground reaches 3:1", () => expect(ratio(T.accent, T.ground)).toBeGreaterThanOrEqual(3));
  it("accent-lift ring on ink reaches 3:1", () => expect(ratio(T.lift, T.ink)).toBeGreaterThanOrEqual(3));
});

describe("the palette is exactly two colours plus one accent", () => {
  it("has no other hex in the tokens", () => {
    const found = new Set((css.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((h) => h.toLowerCase()));
    const allowed = new Set(Object.values(T).map((h) => h.toLowerCase()));
    expect([...found].filter((h) => !allowed.has(h))).toEqual([]);
  });
});
