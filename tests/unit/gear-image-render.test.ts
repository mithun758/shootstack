import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
(globalThis as unknown as { React: typeof React }).React = React; // the component uses the automatic JSX runtime; this runner does not

vi.mock("next/image", () => ({ default: (p: Record<string, unknown>) => React.createElement("img", { src: p.src as string, alt: p.alt as string, width: p.width as number, height: p.height as number }) }));
import type { ResolvedImage } from "@/lib/gear-image";

const photo: ResolvedImage = { id: "i", alt: "Sony 85mm", width: 1800, height: 1200, src: { w1600: "/g/a-1600.webp", w640: "/g/a-640.webp", original: "/g/a" }, attribution: { text: "PHOTO · X", url: null } };
const render = async (props: Record<string, unknown>) => { const { GearImage } = await import("@/components/ui/gear-image"); return renderToStaticMarkup(React.createElement(GearImage, { item: { name: "Sony 85mm", category: "LENS" }, ...props })); };
const attr = (html: string, name: string) => html.match(new RegExp(`${name}="([^"]*)"`))?.[1];

describe("the picture in the product", () => {
  it("sets width and height from what was stored, and picks the 640 or the 1600 file", async () => {
    const small = await render({ image: photo }); expect([attr(small, "width"), attr(small, "height"), attr(small, "src")]).toEqual(["1800", "1200", "/g/a-640.webp"]);
    expect(attr(await render({ image: photo, large: true }), "src")).toBe("/g/a-1600.webp");
  });
  it("describes every picture and marks credited ones", async () => { const h = await render({ image: photo }); expect(attr(h, "alt")).toBe("Sony 85mm"); expect(h).toContain('data-credited="1"'); });
  it("falls back to a drawing hidden from assistive technology when there is no picture", async () => {
    const h = await render({}); expect(h).toContain('data-gear-image="drawing"'); expect(h).toContain("<svg"); expect(h).toContain('aria-hidden="true"'); expect(h).not.toContain("<img");
  });
  it("uses the same box for a photo and for a drawing", async () => { for (const h of [await render({ image: photo, width: 96 }), await render({ width: 96 })]) expect(h).toContain("width:96px;height:72px"); });
});
