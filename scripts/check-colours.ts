/**
 * Fails when a colour value appears anywhere except styles/tokens.css. The palette is two colours plus one accent,
 * and it lives in one file. Allowed: SVG art under public/, tests, and this script.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components", "lib", "styles"];
const SKIP = new Set(["styles/tokens.css"]);
const EXT = /\.(tsx?|css)$/;
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\b(?:text|bg|border|ring|fill|stroke|from|to|via)-(?:white|black|red|green|blue|yellow|orange|purple|pink|gray|slate|zinc|neutral|stone|emerald|rose|indigo|violet|teal|cyan|lime|fuchsia)(?:-\d+)?\b/;

const bad: string[] = [];
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!EXT.test(p) || SKIP.has(p)) continue;
    readFileSync(p, "utf8").split("\n").forEach((line, i) => {
      if (line.includes("colour-ok")) return;
      const code = line.replace(/\/\/.*$/, "");
      const m = code.match(COLOUR);
      // an HTML entity such as &#8377; and the "#" in a URL fragment are not colours
      if (m && !/&#\d+;/.test(m[0]) && !/#[0-9a-fA-F]{3,8}\b/.test(m[0].replace(/^#\d+$/, "x"))) bad.push(`${p}:${i + 1}  ${m[0]}`);
      else if (m && /^#[0-9a-fA-F]{3,8}$/.test(m[0]) && !/^#\d+$/.test(m[0])) bad.push(`${p}:${i + 1}  ${m[0]}`);
    });
  }
}
ROOTS.forEach(walk);
if (bad.length) { console.error(`Colour values outside styles/tokens.css:\n${bad.join("\n")}`); process.exit(1); }
console.log("colours: all values live in styles/tokens.css");
