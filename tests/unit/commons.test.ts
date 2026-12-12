import { describe, expect, it } from "vitest";
import { allowedLicence, pickCandidates, plainAuthor, titleMatches, type CommonsPage } from "@/lib/images/commons";

const page = (o: { lic?: string; w?: number; h?: number; mime?: string; artist?: string; title?: string }): CommonsPage => ({
  title: o.title ?? "File:Sony FX3.jpg",
  imageinfo: [{ url: "https://upload.wikimedia.org/x.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Sony_FX3.jpg", width: o.w ?? 4000, height: o.h ?? 3000, mime: o.mime ?? "image/jpeg",
    extmetadata: { LicenseShortName: o.lic === undefined ? { value: "CC BY-SA 4.0" } : o.lic === "" ? undefined : { value: o.lic }, Artist: { value: o.artist ?? '<a href="//x">J. Doe</a>' } } }],
});

describe("which licences we accept", () => {
  it("takes CC0, public domain, CC BY and CC BY-SA", () => {
    expect(allowedLicence("CC0")).toBe("CC0"); expect(allowedLicence("Public domain")).toBe("Public domain"); expect(allowedLicence("PD-self")).toBe("Public domain");
    expect(allowedLicence("CC BY 4.0")).toBe("CC BY 4.0"); expect(allowedLicence("CC BY-SA 3.0")).toBe("CC BY-SA 3.0"); expect(allowedLicence("CC-BY-SA-2.0")).toBe("CC BY-SA 2.0");
  });
  it("refuses NonCommercial, NoDerivatives, fair use, unknown and missing", () => {
    for (const l of ["CC BY-NC 4.0", "CC BY-ND 2.0", "CC BY-NC-SA 3.0", "Fair use", "All rights reserved", "GFDL", "", undefined]) expect(allowedLicence(l as string)).toBeNull();
  });
});

describe("candidates", () => {
  it("keeps allowed, large, named photos and at most three", () => {
    const ok = [page({}), page({ title: "File:b.jpg" }), page({ title: "File:c.jpg" }), page({ title: "File:d.jpg" })];
    expect(pickCandidates(ok)).toHaveLength(3);
    expect(pickCandidates(ok)[0]).toMatchObject({ author: "J. Doe", licence: "CC BY-SA 4.0", pageUrl: "https://commons.wikimedia.org/wiki/File:Sony_FX3.jpg" });
  });
  it("drops small pictures, bad licences, missing authors and non-photos", () => {
    expect(pickCandidates([page({ w: 1000, h: 800 }), page({ lic: "CC BY-NC 4.0" }), page({ lic: "" }), page({ artist: "" }), page({ mime: "image/svg+xml" }), page({ mime: "image/gif" })])).toEqual([]);
    expect(pickCandidates([page({ w: 1200, h: 100 })])).toHaveLength(1); // long edge counts
  });
  it("reads an author out of HTML", () => { expect(plainAuthor('<a href="x">Anna &amp; Co</a> <span>2020</span>')).toBe("Anna & Co 2020"); });
  it("matches a file title to a model name", () => {
    expect(titleMatches("File:Sony FX3 front.jpg", "Sony FX3")).toBe(true); expect(titleMatches("File:Sony A7 III.jpg", "Sony FX3")).toBe(false);
    expect(titleMatches("File:Aputure_300d.jpg", "Aputure 300d")).toBe(true);
  });
});
