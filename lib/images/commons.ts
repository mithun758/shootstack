/**
 * Picking pictures from Wikimedia Commons, as pure functions so the rules can be tested without the network.
 * Only free licences are allowed: CC0, public domain, CC BY and CC BY-SA. Anything with a NonCommercial or NoDerivatives
 * term, any "fair use" or unknown licence, is dropped.
 */
export interface CommonsMeta { LicenseShortName?: { value: string }; Artist?: { value: string }; Credit?: { value: string }; ImageDescription?: { value: string }; UsageTerms?: { value: string } }
export interface CommonsPage { title: string; imageinfo?: { url: string; descriptionurl: string; width: number; height: number; mime: string; extmetadata?: CommonsMeta }[] }

/** The licence name to show, or null when it is not one we may use. */
export function allowedLicence(short: string | undefined): string | null {
  if (!short) return null;
  const s = short.trim().replace(/\s+/g, " ");
  if (/\b(nc|nd)\b|non-?commercial|no-?deriv/i.test(s) || /fair use|all rights|unknown|gfdl/i.test(s)) return null;
  if (/^cc0\b/i.test(s) || /^cc[- ]?zero/i.test(s)) return "CC0";
  if (/^public domain\b/i.test(s) || /^pd\b/i.test(s)) return "Public domain";
  const m = /^cc[- ]by(?:[- ](sa))?(?:[- ]([0-9](?:\.[0-9])?))?/i.exec(s);
  if (m) return `CC BY${m[1] ? "-SA" : ""}${m[2] ? ` ${m[2]}` : ""}`;
  return null;
}

/** Commons authors come as HTML ("<a href=…>J. Doe</a>"). We keep the readable name only. */
export function plainAuthor(html: string | undefined): string {
  const t = (html ?? "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return t.slice(0, 120);
}

export interface Candidate { title: string; url: string; pageUrl: string; width: number; height: number; author: string; licence: string; mime: string }

/** Keep the usable pictures: allowed licence, a named author, a photo (JPEG/PNG/WebP) and at least 1200 px on the long edge. */
export function pickCandidates(pages: CommonsPage[], limit = 3, minEdge = 1200): Candidate[] {
  const out: Candidate[] = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    if (!ii || !/^image\/(jpeg|png|webp)$/.test(ii.mime)) continue;
    if (Math.max(ii.width, ii.height) < minEdge) continue;
    const licence = allowedLicence(ii.extmetadata?.LicenseShortName?.value);
    if (!licence) continue;
    const author = plainAuthor(ii.extmetadata?.Artist?.value) || plainAuthor(ii.extmetadata?.Credit?.value);
    if (!author) continue;
    out.push({ title: p.title, url: ii.url, pageUrl: ii.descriptionurl, width: ii.width, height: ii.height, author, licence, mime: ii.mime });
    if (out.length >= limit) break;
  }
  return out;
}

/** Does a file title plausibly show this model? Every distinctive word of the search term must appear, in any order. */
export function titleMatches(title: string, term: string): boolean {
  const t = title.toLowerCase().replace(/[_\-.]/g, " ");
  const words = term.toLowerCase().split(/\s+/).filter((w) => w.length > 1 && !["the", "and", "kit"].includes(w));
  return words.length > 0 && words.every((w) => t.includes(w));
}
