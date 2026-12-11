/**
 * The visual families the catalogue falls into. Product shots carry no logos, so one generic image stands for every
 * model that looks alike: "recognisably that type of gear". A single list feeds the seed, the image resolver and the
 * prompts in docs/gear-image-prompts.md, so they cannot drift apart.
 */
export type GearDrawing = "camera" | "lens" | "light" | "gimbal" | "audio" | "grip";

export interface GearModel {
  key: string;
  drawing: GearDrawing;
  /** What goes into `<SUBJECT>` of the image prompt. */
  subject: string;
  /** Matches an item name (lower case, any of these substrings). First model in the list that matches wins, so the specific accessories sit above the cameras they are named for. */
  match: string[];
}

export const GEAR_MODELS: GearModel[] = [
  { key: "camera-cage", drawing: "grip", subject: "aluminium camera cage with a top handle and several threaded mounting points, no camera inside", match: ["cage"] },
  { key: "matte-box", drawing: "grip", subject: "clamp-on cinema matte box with two filter stages, flags and a lens ring, on 15 mm rods", match: ["matte box"] },
  { key: "camera-cinema-compact", drawing: "camera", subject: "compact full-frame cinema camera body with a lens-less mount, a top handle with an XLR audio unit, and a fold-out screen", match: ["fx3", "a7s"] },
  { key: "field-monitor", drawing: "camera", subject: "7-inch on-camera field monitor with a sun hood, a battery plate on the back and an HDMI cable port", match: ["monitor", "ninja", "hollyland"] },
  { key: "lens-zoom-standard", drawing: "lens", subject: "professional standard zoom lens for a mirrorless camera, side view, with a zoom ring, a focus ring and a petal hood", match: ["24-70", "28-75", "18-35", "16-35"] },
  { key: "lens-zoom-tele", drawing: "lens", subject: "long telephoto zoom lens with a tripod foot collar and a large petal hood", match: ["70-200"] },
  { key: "lens-prime", drawing: "lens", subject: "fast prime lens for a mirrorless camera, short barrel with a smooth focus ring and a petal hood", match: ["35mm f/1.4", "85mm"] },
  { key: "lens-cine-wide", drawing: "lens", subject: "manual cinema prime lens, wide angle, with geared focus and iris rings and engraved-free barrel", match: ["samyang", "12mm"] },
  { key: "filter-nd-set", drawing: "lens", subject: "set of three round neutral-density glass filters in a zipped pouch, fanned out", match: ["nd filter", "tiffen"] },
  { key: "light-led-fresnel", drawing: "light", subject: "large 300-watt LED studio light head with a bowens mount, a reflector dish and a separate control box", match: ["300d", "120d", "vl300"] },
  { key: "light-led-panel", drawing: "light", subject: "flat LED video panel light on a small stand head, with a diffuser and a handle", match: ["amaran", "sl60w", "forza", "kino flo", "diva"] },
  { key: "light-led-tube", drawing: "light", subject: "two slim LED tube lights lying side by side, each with end mounts and a small control screen", match: ["pavotube", "mc pro"] },
  { key: "light-softbox-dome", drawing: "light", subject: "collapsible lantern-style softbox dome with a bowens ring and a fabric grid", match: ["lightdome"] },
  { key: "tripod-fluid", drawing: "grip", subject: "video tripod with a fluid head and a long pan handle, legs spread", match: ["tripod", "manfrotto"] },
  { key: "gimbal-3-axis", drawing: "gimbal", subject: "three-axis handheld camera gimbal with a side grip, a quick-release plate and no camera on it", match: ["rs 3", "rs 4", "rsc 2", "crane", "weebill", "ronin"] },
  { key: "mic-shotgun", drawing: "audio", subject: "shotgun microphone with a foam windshield on a shock mount", match: ["mke", "ntg5"] },
  { key: "mic-wireless-kit", drawing: "audio", subject: "wireless microphone kit: a receiver, two small transmitters with clip-on lavalier microphones, and a charging case", match: ["wireless", "mic 2"] },
  { key: "recorder-field", drawing: "audio", subject: "handheld field audio recorder with a stereo microphone capsule and a small screen", match: ["zoom h6", "recorder"] },
];

/** The model an item belongs to, from its name. Null when nothing matches (the item then falls back to a drawing). */
export function gearModelFor(name: string): GearModel | null {
  const n = name.toLowerCase();
  return GEAR_MODELS.find((m) => m.match.some((s) => n.includes(s))) ?? null;
}
export const imageKeyFor = (name: string): string | null => gearModelFor(name)?.key ?? null;

/** Which drawing stands in for an item with no image. Category first, then the name for grip. */
export function drawingFor(category: string, name: string): GearDrawing {
  const model = gearModelFor(name);
  if (model) return model.drawing;
  const c = category.toUpperCase();
  return c === "CAMERA" ? "camera" : c === "LENS" ? "lens" : c === "LIGHTING" ? "light" : c === "GIMBAL" ? "gimbal" : c === "AUDIO" ? "audio" : "grip";
}
