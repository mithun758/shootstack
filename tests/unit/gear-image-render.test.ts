import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
(globalThis as unknown as { React: typeof React }).React = React; // the component uses the automatic JSX runtime; this runner does not

vi.mock("@/lib/gear-images.json", () => ({ default: { "lens-prime": { full: { width: 1600, height: 1040 }, small: { width: 640, height: 416 } } } }));
vi.mock("next/image", () => ({ default: (p: Record<string, unknown>) => React.createElement("img", { src: p.src as string, alt: p.alt as string, width: p.width as number, height: p.height as number, "data-fill": p.fill ? "1" : undefined }) }));

const render = async (item: { name: string; category: string; imageKey?: string | null; catalogImagePath?: string | null }, props: Record<string, unknown> = {}) => {
  const { GearImage } = await import("@/components/ui/gear-image");
  return renderToStaticMarkup(React.createElement(GearImage, { item, ...props }));
};
const attr = (html: string, name: string) => html.match(new RegExp(`${name}="([^"]*)"`))?.[1];

describe("the picture in the product", () => {
  it("sets width and height from the manifest, never from a guess", async () => {
    const small = await render({ name: "Sony 85mm", category: "LENS", imageKey: "lens-prime" });
    expect([attr(small, "width"), attr(small, "height")]).toEqual(["640", "416"]);
    expect(attr(small, "src")).toBe("/assets/gear/lens-prime-640.webp");
    const large = await render({ name: "Sony 85mm", category: "LENS", imageKey: "lens-prime" }, { large: true });
    expect([attr(large, "width"), attr(large, "height")]).toEqual(["1600", "1040"]);
    expect(attr(large, "src")).toBe("/assets/gear/lens-prime-1600.webp");
  });
  it("describes every picture, so nothing is silent to a screen reader", async () => {
    expect(attr(await render({ name: "Sony 85mm", category: "LENS", imageKey: "lens-prime" }), "alt")).toBe("Sony 85mm");
  });
  it("falls back to a drawing when the key has no image, and the drawing is hidden from assistive technology", async () => {
    const html = await render({ name: "Aputure 300d II", category: "LIGHTING", imageKey: "light-led-fresnel" });
    expect(html).toContain('data-gear-image="drawing"'); expect(html).toContain("<svg"); expect(html).toContain('aria-hidden="true"'); expect(html).not.toContain("<img");
  });
  it("shows an uploaded photo ahead of everything else", async () => {
    const html = await render({ name: "Sony 85mm", category: "LENS", imageKey: "lens-prime", catalogImagePath: "houses/h/items/i/p.webp" });
    expect(html).toContain('data-gear-image="uploaded"'); expect(attr(html, "src")).toMatch(/gear-public\/houses\/h\/items\/i\/p\.webp$/);
  });
  it("always fills its frame: the same box for a photo and for a drawing", async () => {
    const photo = await render({ name: "x", category: "LENS", imageKey: "lens-prime" }, { width: 96 });
    const drawing = await render({ name: "x", category: "LENS" }, { width: 96 });
    for (const html of [photo, drawing]) expect(html).toContain("width:96px;height:72px");
  });
});
