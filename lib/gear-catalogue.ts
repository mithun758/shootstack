import type { GearDrawing } from "./gear-models";

/**
 * Every model the demo house stocks: its key (shared by all units of it), brand, and what to search Wikimedia Commons for.
 * The key is what pictures attach to, so a model's gallery follows every unit of it.
 */
export interface GearModel2 { key: string; name: string; brand: string; category: "CAMERA" | "LENS" | "LIGHTING" | "GIMBAL" | "AUDIO"; drawing: GearDrawing; terms: string[] }

const m = (key: string, name: string, brand: string, category: GearModel2["category"], drawing: GearDrawing, terms: string[]): GearModel2 => ({ key, name, brand, category, drawing, terms });

export const GEAR_CATALOGUE: GearModel2[] = [
  m("sony-fx3", "Sony FX3 Cinema Line Camera", "Sony", "CAMERA", "camera", ["Sony FX3", "Sony ILME-FX3"]),
  m("sony-a7s-iii", "Sony A7S III", "Sony", "CAMERA", "camera", ["Sony A7S III", "Sony Alpha 7S III", "Sony ILCE-7SM3"]),
  m("smallhd-indie-7", "SmallHD Indie 7 Monitor", "SmallHD", "CAMERA", "camera", ["SmallHD Indie 7", "SmallHD monitor"]),
  m("atomos-ninja-v-plus", "Atomos Ninja V+", "Atomos", "CAMERA", "camera", ["Atomos Ninja V", "Atomos Ninja"]),
  m("tilta-cage-fx3", "Tilta Camera Cage for FX3", "Tilta", "CAMERA", "grip", ["Tilta camera cage", "camera cage FX3"]),
  m("smallrig-matte-box", "SmallRig Matte Box Kit", "SmallRig", "CAMERA", "grip", ["SmallRig matte box", "clamp-on matte box"]),
  m("sony-fe-24-70-gm-ii", "Sony 24-70mm f/2.8 GM II", "Sony", "LENS", "lens", ["Sony FE 24-70mm F2.8 GM II", "Sony SEL2470GM2", "Sony 24-70mm GM"]),
  m("sony-fe-16-35-gm", "Sony 16-35mm f/2.8 GM", "Sony", "LENS", "lens", ["Sony FE 16-35mm F2.8 GM", "Sony SEL1635GM"]),
  m("sony-fe-70-200-gm-ii", "Sony 70-200mm f/2.8 GM II", "Sony", "LENS", "lens", ["Sony FE 70-200mm F2.8 GM OSS II", "Sony SEL70200GM2"]),
  m("sony-fe-35-gm", "Sony 35mm f/1.4 GM", "Sony", "LENS", "lens", ["Sony FE 35mm F1.4 GM", "Sony SEL35F14GM"]),
  m("sigma-18-35-art", "Sigma 18-35mm f/1.8 Art", "Sigma", "LENS", "lens", ["Sigma 18-35mm F1.8 DC HSM Art"]),
  m("sigma-85-dg-dn", "Sigma 85mm f/1.4 DG DN", "Sigma", "LENS", "lens", ["Sigma 85mm F1.4 DG DN Art", "Sigma 85mm f/1.4"]),
  m("tamron-28-75-g2", "Tamron 28-75mm f/2.8 G2", "Tamron", "LENS", "lens", ["Tamron 28-75mm F/2.8 Di III VXD G2", "Tamron 28-75mm"]),
  m("samyang-12-t2-2", "Samyang 12mm T2.2 Cine", "Samyang", "LENS", "lens", ["Samyang 12mm T2.2 Cine", "Samyang VDSLR 12mm"]),
  m("tiffen-nd-set", "Tiffen ND Filter Set 82mm", "Tiffen", "LENS", "lens", ["Tiffen ND filter", "neutral density filter set"]),
  m("aputure-300d-ii", "Aputure 300d II", "Aputure", "LIGHTING", "light", ["Aputure 300d", "Aputure Light Storm 300d"]),
  m("aputure-120d-ii", "Aputure 120d II", "Aputure", "LIGHTING", "light", ["Aputure 120d", "Aputure Light Storm 120d"]),
  m("aputure-amaran-200x", "Aputure Amaran 200x", "Aputure", "LIGHTING", "light", ["Aputure Amaran 200x", "Amaran 200x S"]),
  m("aputure-amaran-100x", "Aputure Amaran 100x", "Aputure", "LIGHTING", "light", ["Aputure Amaran 100x", "Amaran 100x S"]),
  m("aputure-mc-pro-4", "Aputure MC Pro RGB (4 kit)", "Aputure", "LIGHTING", "light", ["Aputure MC Pro", "Aputure MC"]),
  m("godox-sl60w", "Godox SL60W", "Godox", "LIGHTING", "light", ["Godox SL60W", "Godox SL-60W"]),
  m("godox-vl300", "Godox VL300", "Godox", "LIGHTING", "light", ["Godox VL300"]),
  m("nanlite-forza-60b", "Nanlite Forza 60B", "Nanlite", "LIGHTING", "light", ["Nanlite Forza 60", "Nanlite Forza"]),
  m("nanlite-pavotube-ii-30x", "Nanlite PavoTube II 30X (2 kit)", "Nanlite", "LIGHTING", "light", ["Nanlite PavoTube", "PavoTube II 30X"]),
  m("aputure-lightdome-ii", "Aputure Lightdome II", "Aputure", "LIGHTING", "light", ["Aputure Light Dome", "Aputure Lightdome"]),
  m("manfrotto-nitrotech-612", "Manfrotto Nitrotech 612 Tripod", "Manfrotto", "LIGHTING", "grip", ["Manfrotto Nitrotech 612", "Manfrotto video tripod fluid head"]),
  m("kino-flo-diva-lite-415", "Kino Flo Diva-Lite 415", "Kino Flo", "LIGHTING", "light", ["Kino Flo Diva-Lite", "Kino Flo Diva Lite 415"]),
  m("dji-rs-3-pro", "DJI RS 3 Pro", "DJI", "GIMBAL", "gimbal", ["DJI RS 3 Pro", "DJI Ronin RS 3 Pro"]),
  m("dji-rs-3", "DJI RS 3", "DJI", "GIMBAL", "gimbal", ["DJI RS 3", "DJI Ronin RS 3"]),
  m("dji-rs-4-pro", "DJI RS 4 Pro Combo", "DJI", "GIMBAL", "gimbal", ["DJI RS 4 Pro", "DJI Ronin RS 4"]),
  m("dji-rsc-2", "DJI RSC 2", "DJI", "GIMBAL", "gimbal", ["DJI RSC 2", "DJI Ronin-SC 2"]),
  m("zhiyun-crane-4", "Zhiyun Crane 4", "Zhiyun", "GIMBAL", "gimbal", ["Zhiyun Crane 4", "Zhiyun-Tech Crane"]),
  m("zhiyun-weebill-3s", "Zhiyun Weebill 3S", "Zhiyun", "GIMBAL", "gimbal", ["Zhiyun Weebill 3S", "Zhiyun Weebill S"]),
  m("dji-ronin-4d", "DJI Ronin 4D Handle Kit", "DJI", "GIMBAL", "gimbal", ["DJI Ronin 4D", "DJI Ronin 4D-6K"]),
  m("sennheiser-mke-600", "Sennheiser MKE 600", "Sennheiser", "AUDIO", "audio", ["Sennheiser MKE 600"]),
  m("rode-ntg5", "Rode NTG5", "Rode", "AUDIO", "audio", ["Rode NTG5", "Røde NTG5"]),
  m("rode-wireless-pro", "Rode Wireless PRO", "Rode", "AUDIO", "audio", ["Rode Wireless PRO", "Røde Wireless PRO"]),
  m("dji-mic-2", "DJI Mic 2 (2 TX kit)", "DJI", "AUDIO", "audio", ["DJI Mic 2", "DJI Mic wireless microphone"]),
  m("zoom-h6", "Zoom H6 Recorder", "Zoom", "AUDIO", "audio", ["Zoom H6", "Zoom H6 Handy Recorder"]),
  m("hollyland-mars-4k", "Hollyland Mars 4K Monitor TX/RX", "Hollyland", "AUDIO", "camera", ["Hollyland Mars 4K", "Hollyland Mars"]),
];

const byName = new Map(GEAR_CATALOGUE.map((g) => [g.name.toLowerCase(), g]));
const byKey = new Map(GEAR_CATALOGUE.map((g) => [g.key, g]));
export const modelByName = (name: string): GearModel2 | null => byName.get(name.toLowerCase()) ?? null;
export const modelByKey = (key: string): GearModel2 | null => byKey.get(key) ?? null;
export const modelKeyFor = (name: string): string | null => modelByName(name)?.key ?? null;
export const BRANDS = [...new Set(GEAR_CATALOGUE.map((g) => g.brand))].sort();
