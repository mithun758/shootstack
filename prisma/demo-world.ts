/**
 * The demo world as plain data. No database, no Prisma: the seed writes it, and the landing page reads it, so every
 * demo figure on the page is computed from the same rows the app shows. Anything derived here is labelled DEMO DATA
 * wherever it appears. Nothing is invented on the page itself.
 */
import { itemDepositPaise, type DepositRule } from "../lib/domain/deposit";

const paise = (rupees: number) => rupees * 100;

export const HOUSES = [
  { name: "Frame & Flare Rentals", address: "14, 80 Feet Road, Indiranagar, Bengaluru 560038", pickupLocation: "Ground floor, Indiranagar" },
  { name: "Lensworks Bengaluru", address: "221, 5th Block, Koramangala, Bengaluru 560095", pickupLocation: "Studio entrance, Koramangala" },
  { name: "Northlight Gear Co.", address: "7, Cunningham Road, Vasanth Nagar, Bengaluru 560052", pickupLocation: "Reception, Cunningham Road" },
];

export type Seed = [name: string, category: string, valueRupees: number, dayRateRupees: number, components: string[]];
export const CATALOGUE: Seed[] = [
  ["Sony FX3 Cinema Line Camera", "CAMERA", 395000, 6500, ["Camera body", "Battery NP-FZ100 x2", "Charger", "Body cap", "XLR handle unit"]],
  ["Sony A7S III", "CAMERA", 320000, 5000, ["Camera body", "Battery NP-FZ100 x2", "Charger", "Body cap"]],
  ["Sony 24-70mm f/2.8 GM II", "LENS", 215000, 2800, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sony 16-35mm f/2.8 GM", "LENS", 190000, 2500, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sony 70-200mm f/2.8 GM II", "LENS", 250000, 3200, ["Lens", "Front cap", "Rear cap", "Hood", "Tripod foot"]],
  ["Sony 35mm f/1.4 GM", "LENS", 145000, 2000, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sigma 18-35mm f/1.8 Art", "LENS", 75000, 1400, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sigma 85mm f/1.4 DG DN", "LENS", 90000, 1500, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Tamron 28-75mm f/2.8 G2", "LENS", 80000, 1200, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Samyang 12mm T2.2 Cine", "LENS", 55000, 1100, ["Lens", "Front cap", "Rear cap", "Gear ring"]],
  ["Aputure 300d II", "LIGHTING", 105000, 2200, ["Light head", "Control box", "Reflector", "Power cable", "Head cable", "Carry case"]],
  ["Aputure 120d II", "LIGHTING", 70000, 1500, ["Light head", "Control box", "Reflector", "Power cable", "Carry case"]],
  ["Aputure Amaran 200x", "LIGHTING", 42000, 1100, ["Light head", "Controller", "Reflector", "Power adapter", "Carry bag"]],
  ["Aputure Amaran 100x", "LIGHTING", 28000, 800, ["Light head", "Reflector", "Power adapter", "Carry bag"]],
  ["Aputure MC Pro RGB (4 kit)", "LIGHTING", 68000, 1300, ["Light x4", "Charging case", "Diffusers x4", "Clamps x4"]],
  ["Godox SL60W", "LIGHTING", 14000, 450, ["Light head", "Reflector", "Power cable"]],
  ["Godox VL300", "LIGHTING", 52000, 1200, ["Light head", "Reflector", "Power cable", "Carry case"]],
  ["Nanlite Forza 60B", "LIGHTING", 36000, 900, ["Light head", "Reflector", "Power adapter", "Carry bag"]],
  ["Nanlite PavoTube II 30X (2 kit)", "LIGHTING", 42000, 1000, ["Tube x2", "Power adapters x2", "Mounts x2", "Carry case"]],
  ["Aputure Lightdome II", "LIGHTING", 22000, 600, ["Softbox", "Bowens ring", "Grid", "Carry bag"]],
  ["Manfrotto Nitrotech 612 Tripod", "LIGHTING", 38000, 700, ["Tripod", "Fluid head", "Carry bag"]],
  ["DJI RS 3 Pro", "GIMBAL", 82000, 1800, ["Gimbal", "Battery grip", "Quick-release plate", "Tripod base", "Carry case", "Charging cable"]],
  ["DJI RS 3", "GIMBAL", 52000, 1200, ["Gimbal", "Quick-release plate", "Tripod base", "Carry case", "Charging cable"]],
  ["DJI RS 4 Pro Combo", "GIMBAL", 95000, 2000, ["Gimbal", "Briefcase handle", "Extended grip", "Focus motor", "Carry case"]],
  ["DJI RSC 2", "GIMBAL", 38000, 900, ["Gimbal", "Quick-release plate", "Tripod base", "Carry case"]],
  ["Zhiyun Crane 4", "GIMBAL", 62000, 1300, ["Gimbal", "Handle grip", "Quick-release plate", "Carry case"]],
  ["Zhiyun Weebill 3S", "GIMBAL", 36000, 800, ["Gimbal", "Handle grip", "Tripod base", "Carry case"]],
  ["DJI Ronin 4D Handle Kit", "GIMBAL", 120000, 2600, ["Gimbal stabiliser", "Handle", "Battery", "Carry case"]],
  ["Sennheiser MKE 600", "AUDIO", 30000, 600, ["Shotgun mic", "Foam windshield", "Shock mount", "XLR cable"]],
  ["Rode NTG5", "AUDIO", 34000, 650, ["Shotgun mic", "Windshield", "Shock mount", "Pouch"]],
  ["Rode Wireless PRO", "AUDIO", 32000, 700, ["Receiver", "Transmitters x2", "Lavalier mics x2", "Charging case"]],
  ["DJI Mic 2 (2 TX kit)", "AUDIO", 24000, 600, ["Receiver", "Transmitters x2", "Charging case", "Windscreens"]],
  ["Zoom H6 Recorder", "AUDIO", 28000, 550, ["Recorder", "Capsule X/Y", "SD card", "Batteries x4"]],
  ["Hollyland Mars 4K Monitor TX/RX", "AUDIO", 48000, 1200, ["Transmitter", "Receiver", "Antennas", "Cables", "Carry case"]],
  ["SmallHD Indie 7 Monitor", "CAMERA", 110000, 1600, ["Monitor", "Sun hood", "Battery plate", "HDMI cable"]],
  ["Atomos Ninja V+", "CAMERA", 92000, 1400, ["Recorder", "Battery x2", "Charger", "HDMI cable"]],
  ["Tilta Camera Cage for FX3", "CAMERA", 18000, 400, ["Cage", "Top handle", "Allen keys"]],
  ["SmallRig Matte Box Kit", "CAMERA", 24000, 500, ["Matte box", "Rod adapters", "Filter tray", "Flags"]],
  ["Tiffen ND Filter Set 82mm", "LENS", 16000, 350, ["ND 0.6", "ND 0.9", "ND 1.2", "Pouch"]],
  ["Kino Flo Diva-Lite 415", "LIGHTING", 88000, 1700, ["Fixture", "Ballast", "Barn doors", "Power cable", "Carry case"]],
];


export const TEMPLATES: Record<string, { category: string; qty: number }[]> = {
  product: [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 2 }, { category: "LIGHTING", qty: 3 }],
  interview: [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 1 }, { category: "LIGHTING", qty: 2 }, { category: "AUDIO", qty: 2 }],
  "travel vlog": [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 1 }, { category: "GIMBAL", qty: 1 }, { category: "AUDIO", qty: 1 }],
  food: [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 2 }, { category: "LIGHTING", qty: 2 }],
};

/** The seed's serial scheme and deposit rule, in one place. */
export const serialFor = (index: number, category: string) => `${category.slice(0, 3)}-${String(1000 + index)}`;
export function depositRuleFor(valueRupees: number): DepositRule {
  return valueRupees < 30000 ? { type: "FIXED", amount: paise(Math.round(valueRupees * 0.5)) } : { type: "PERCENT_OF_VALUE", amount: 25 };
}
export const itemDepositFor = (s: Seed) => itemDepositPaise(depositRuleFor(s[2]), paise(s[2]));

/** The item the passport diagram describes. */
export const PASSPORT_ITEM = {
  index: CATALOGUE.findIndex((s) => s[0].startsWith("Sony 24-70mm")),
  get name() { return CATALOGUE[this.index][0]; },
  get serial() { return serialFor(this.index, CATALOGUE[this.index][1]); },
  lastHandover: "2026-12-03",
  lastHandoverNote: "Returned OK, 4 photos",
  condition: "OK",
  repairs: "1 · zoom ring re-lubricated, 21 Nov",
  quirk: "Zoom ring a little stiff past 50 mm",
} as const;

/** One kit per demo brief: named items from the catalogue, so rate and deposit are sums of real rows. */
export const DEMO_KITS: Record<string, { label: string; items: string[] }> = {
  product: { label: "Product", items: ["Sony FX3 Cinema Line Camera", "Sony 24-70mm f/2.8 GM II", "Sigma 85mm f/1.4 DG DN", "Aputure 300d II", "Aputure 120d II", "Aputure Lightdome II"] },
  interview: { label: "Interview", items: ["Sony A7S III", "Sony 35mm f/1.4 GM", "Aputure 120d II", "Aputure Amaran 100x", "Rode Wireless PRO", "Sennheiser MKE 600"] },
  "travel vlog": { label: "Travel vlog", items: ["Sony A7S III", "Sony 16-35mm f/2.8 GM", "DJI RS 3", "DJI Mic 2 (2 TX kit)"] },
  food: { label: "Food", items: ["Sony A7S III", "Sony 24-70mm f/2.8 GM II", "Sigma 85mm f/1.4 DG DN", "Aputure Amaran 100x", "Godox SL60W"] },
};
export function kitTotals(type: keyof typeof DEMO_KITS | string) {
  const kit = DEMO_KITS[type];
  const rows = kit.items.map((n) => { const s = CATALOGUE.find((c) => c[0] === n); if (!s) throw new Error(`demo kit names an item that is not in the catalogue: ${n}`); return s; });
  return {
    label: kit.label, items: rows.map((r) => r[0]), count: rows.length,
    dayRatePaise: rows.reduce((t, r) => t + paise(r[3]), 0),
    depositPaise: rows.reduce((t, r) => t + itemDepositFor(r), 0),
  };
}

/** Six orders in mixed states. Settled ones carry the return scan and the deposit release, which the proof section reads. */
export interface DemoOrder { code: string; renter: string; status: "SETTLED" | "RETURNED_PENDING_INSPECTION" | "PICKED_UP"; returnedAt?: string; releasedAt?: string; deductedPaise?: number }
export const DEMO_ORDERS: DemoOrder[] = [
  { code: "SS-1A001", renter: "Ananya Rao", status: "SETTLED", returnedAt: "2026-11-14T11:02:00Z", releasedAt: "2026-11-14T11:08:00Z" },
  { code: "SS-1A002", renter: "Rohan Mehta", status: "SETTLED", returnedAt: "2026-11-21T09:30:00Z", releasedAt: "2026-11-21T09:39:00Z" },
  { code: "SS-1A003", renter: "Meera Iyer", status: "SETTLED", returnedAt: "2026-11-27T12:15:00Z", releasedAt: "2026-11-27T12:26:00Z", deductedPaise: paise(2000) },
  { code: "SS-1A004", renter: "Karthik Nair", status: "SETTLED", returnedAt: "2026-12-03T10:20:00Z", releasedAt: "2026-12-03T10:34:00Z" },
  { code: "SS-1A005", renter: "Zoya Khan", status: "RETURNED_PENDING_INSPECTION", returnedAt: "2026-12-09T13:00:00Z" },
  { code: "SS-1A006", renter: "Ananya Rao", status: "PICKED_UP" },
];

/** Minutes from return scan to deposit release, for each settled order, oldest first. */
export const releaseMinutes = (): number[] => DEMO_ORDERS.filter((o) => o.returnedAt && o.releasedAt).map((o) => Math.round((Date.parse(o.releasedAt!) - Date.parse(o.returnedAt!)) / 60_000));
export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length / 2;
  return s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2;
}
/** An ASSUMPTION, not a measurement: days a deposit takes to come back under an informal process. One per settled order. */
export const INFORMAL_REFUND_DAYS = [14, 21, 11, 28] as const;

export const HOUSES_LIVE = 1;
export const figures = () => ({
  itemsListed: CATALOGUE.length,
  medianReleaseMinutes: median(releaseMinutes()),
  housesLive: HOUSES_LIVE,
  templates: Object.keys(TEMPLATES).length,
});

/** Four briefs a renter can pick instead of dropping their own. Written like the ones brands actually send. */
export const DEMO_BRIEFS: { id: string; title: string; from: string; text: string }[] = [
  { id: "product", title: "Aurora serum launch", from: "Aurora Skin · product",
    text: `Aurora Skin: Vitamin C serum launch\nWe need a 2-day product shoot at a studio in Bengaluru for the launch of our new serum.\nLocation: Studio, Indiranagar, Bengaluru\nLighting: soft studio lighting, clean white sweep, glossy highlights on the bottle and texture shots\nDeliverables:\n- 3 reels, 30 seconds each\n- 12 hero stills for the product page\n- 1 unboxing video` },
  { id: "interview", title: "Founder interview", from: "Northwind Labs · interview",
    text: `Northwind Labs: founder interview series\nA one-day sit-down interview with our founder, with a short Q&A panel afterwards, at our office in Bengaluru.\nLight: natural window light, with a soft fill if the day is cloudy.\nClean lav audio matters more than anything. Quiet room, two angles.\nDeliverables: 1 long-form YouTube video, 4 cutdowns for Instagram` },
  { id: "travel vlog", title: "Coorg weekend vlog", from: "Wanderly · travel vlog",
    text: `Wanderly: Coorg weekend travel vlog\nA 3-day road trip vlog through Coorg: homestay, coffee estate walk, a sunrise hike, and sightseeing. Handheld and gimbal shots, a lot of walking.\nGolden hour and outdoor daylight, some low light at the homestay at night.\nDeliverables: 1 YouTube vlog, 3 reels, 2 shorts` },
  { id: "food", title: "Cafe menu shoot", from: "Brew & Bake · food",
    text: `Brew & Bake: new cafe menu\nA 1-day food shoot at our cafe in Koramangala, Bengaluru. We want the new menu plated and shot, the chef cooking, and the kitchen at work.\nLight: natural daylight from the big windows, moody low light for the evening dishes.\nDeliverables:\n- 8 plated dish stills\n- 2 reels showing the cooking\n- 1 menu video` },
];

/** The two people a demo can sign in as. Their numbers are inside the test range, so the fixed code works for them (in demo or development only). */
export const DEMO_PERSONAS = {
  renter: { phone: "+919000000011", label: "demo renter", name: "Ananya Rao" },
  admin: { phone: "+919000000002", label: "demo admin", name: "Frame & Flare Rentals" },
} as const;
