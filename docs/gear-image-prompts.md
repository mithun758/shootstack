# Gear images: prompts

18 images cover all 40 items in the demo catalogue. Product shots carry no logos or markings, so each stands for every
model that looks alike. Generate each one, save it as PNG, then run `pnpm gear:key`.

## Save them as

`public/assets/source/gear/<key>.png`  (for example `public/assets/source/gear/lens-prime.png`)

`pnpm gear:key` removes the green, trims the image, and writes `public/assets/gear/<key>-1600.webp|avif` and `-640.webp|avif`
plus `lib/gear-images.json` (each file's real pixel size). Until a key has an image, the app draws a hairline line drawing of that kind of gear, so
nothing is ever empty. Do not use images from the web, manufacturers or retailers.

## The rules every prompt follows

- Photoreal studio product photograph against a flat, evenly lit pure chroma-green (#00FF00) backdrop.
- The product is strictly neutral in colour: grey, black or silver, no colour cast.
- Soft directional light falls from the upper left. One crisp specular line runs along the longest edge.
- Three-quarter view, with the product in the right half of the frame, in sharp focus.
- Nothing else in the frame: no floor, no reflection, no shadow on the backdrop, no props, no hands.
- No brand logos, text, serial numbers or markings anywhere on the product.

## The prompt

Replace `<SUBJECT>` with the line in the table.

> Photoreal studio product photograph of a <SUBJECT>. Strictly neutral grey, black and silver, with no colour cast.
> No brand logos, text or markings on the product. Soft directional light falls from the upper left, with one crisp
> specular highlight line along its longest edge. Three-quarter view, the product fills the right half of the frame,
> sharp focus. Flat, evenly lit pure chroma-green (#00FF00) backdrop. Nothing else in the frame: no floor, no reflection,
> no shadow on the backdrop.

## The 18 images

### 1. `camera-cage`

- **File:** `public/assets/source/gear/camera-cage.png`
- **<SUBJECT>:** aluminium camera cage with a top handle and several threaded mounting points, no camera inside
- **Stands for:** Tilta Camera Cage for FX3

### 2. `matte-box`

- **File:** `public/assets/source/gear/matte-box.png`
- **<SUBJECT>:** clamp-on cinema matte box with two filter stages, flags and a lens ring, on 15 mm rods
- **Stands for:** SmallRig Matte Box Kit

### 3. `camera-cinema-compact`

- **File:** `public/assets/source/gear/camera-cinema-compact.png`
- **<SUBJECT>:** compact full-frame cinema camera body with a lens-less mount, a top handle with an XLR audio unit, and a fold-out screen
- **Stands for:** Sony FX3 Cinema Line Camera, Sony A7S III

### 4. `field-monitor`

- **File:** `public/assets/source/gear/field-monitor.png`
- **<SUBJECT>:** 7-inch on-camera field monitor with a sun hood, a battery plate on the back and an HDMI cable port
- **Stands for:** Hollyland Mars 4K Monitor TX/RX, SmallHD Indie 7 Monitor, Atomos Ninja V+

### 5. `lens-zoom-standard`

- **File:** `public/assets/source/gear/lens-zoom-standard.png`
- **<SUBJECT>:** professional standard zoom lens for a mirrorless camera, side view, with a zoom ring, a focus ring and a petal hood
- **Stands for:** Sony 24-70mm f/2.8 GM II, Sony 16-35mm f/2.8 GM, Sigma 18-35mm f/1.8 Art, Tamron 28-75mm f/2.8 G2

### 6. `lens-zoom-tele`

- **File:** `public/assets/source/gear/lens-zoom-tele.png`
- **<SUBJECT>:** long telephoto zoom lens with a tripod foot collar and a large petal hood
- **Stands for:** Sony 70-200mm f/2.8 GM II

### 7. `lens-prime`

- **File:** `public/assets/source/gear/lens-prime.png`
- **<SUBJECT>:** fast prime lens for a mirrorless camera, short barrel with a smooth focus ring and a petal hood
- **Stands for:** Sony 35mm f/1.4 GM, Sigma 85mm f/1.4 DG DN

### 8. `lens-cine-wide`

- **File:** `public/assets/source/gear/lens-cine-wide.png`
- **<SUBJECT>:** manual cinema prime lens, wide angle, with geared focus and iris rings and engraved-free barrel
- **Stands for:** Samyang 12mm T2.2 Cine

### 9. `filter-nd-set`

- **File:** `public/assets/source/gear/filter-nd-set.png`
- **<SUBJECT>:** set of three round neutral-density glass filters in a zipped pouch, fanned out
- **Stands for:** Tiffen ND Filter Set 82mm

### 10. `light-led-fresnel`

- **File:** `public/assets/source/gear/light-led-fresnel.png`
- **<SUBJECT>:** large 300-watt LED studio light head with a bowens mount, a reflector dish and a separate control box
- **Stands for:** Aputure 300d II, Aputure 120d II, Godox VL300

### 11. `light-led-panel`

- **File:** `public/assets/source/gear/light-led-panel.png`
- **<SUBJECT>:** flat LED video panel light on a small stand head, with a diffuser and a handle
- **Stands for:** Aputure Amaran 200x, Aputure Amaran 100x, Godox SL60W, Nanlite Forza 60B, Kino Flo Diva-Lite 415

### 12. `light-led-tube`

- **File:** `public/assets/source/gear/light-led-tube.png`
- **<SUBJECT>:** two slim LED tube lights lying side by side, each with end mounts and a small control screen
- **Stands for:** Aputure MC Pro RGB (4 kit), Nanlite PavoTube II 30X (2 kit)

### 13. `light-softbox-dome`

- **File:** `public/assets/source/gear/light-softbox-dome.png`
- **<SUBJECT>:** collapsible lantern-style softbox dome with a bowens ring and a fabric grid
- **Stands for:** Aputure Lightdome II

### 14. `tripod-fluid`

- **File:** `public/assets/source/gear/tripod-fluid.png`
- **<SUBJECT>:** video tripod with a fluid head and a long pan handle, legs spread
- **Stands for:** Manfrotto Nitrotech 612 Tripod

### 15. `gimbal-3-axis`

- **File:** `public/assets/source/gear/gimbal-3-axis.png`
- **<SUBJECT>:** three-axis handheld camera gimbal with a side grip, a quick-release plate and no camera on it
- **Stands for:** DJI RS 3 Pro, DJI RS 3, DJI RS 4 Pro Combo, DJI RSC 2, Zhiyun Crane 4, Zhiyun Weebill 3S, DJI Ronin 4D Handle Kit

### 16. `mic-shotgun`

- **File:** `public/assets/source/gear/mic-shotgun.png`
- **<SUBJECT>:** shotgun microphone with a foam windshield on a shock mount
- **Stands for:** Sennheiser MKE 600, Rode NTG5

### 17. `mic-wireless-kit`

- **File:** `public/assets/source/gear/mic-wireless-kit.png`
- **<SUBJECT>:** wireless microphone kit: a receiver, two small transmitters with clip-on lavalier microphones, and a charging case
- **Stands for:** Rode Wireless PRO, DJI Mic 2 (2 TX kit)

### 18. `recorder-field`

- **File:** `public/assets/source/gear/recorder-field.png`
- **<SUBJECT>:** handheld field audio recorder with a stereo microphone capsule and a small screen
- **Stands for:** Zoom H6 Recorder

