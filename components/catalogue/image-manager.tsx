"use client";
import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, Input } from "@/components/ui/inputs";
import { GearImage } from "@/components/ui/gear-image";
import { manageImageAction, reorderImagesAction } from "@/app/(inventory)/actions";
import type { ResolvedImage } from "@/lib/gear-image";
import { cn } from "@/lib/utils";

export interface ManagedImage { id: string; src: string; width: number; height: number; status: "PENDING_REVIEW" | "APPROVED" | "REJECTED"; isCover: boolean; scope: "model" | "unit"; source: string; credit: string | null }
const MAX = 8;
const SOURCES = [["UPLOAD", "My own photo"], ["WIKIMEDIA", "Wikimedia Commons"], ["UNSPLASH", "Unsplash"], ["PEXELS", "Pexels"]] as const;

/** Up to 8 pictures per model: drop or take a photo, frame it 4:3, reorder, choose the cover, and see it where customers and staff will. */
export function ImageManager({ itemId, itemName, category, images, canCheckLicence, modelKey }: { itemId: string; itemName: string; category: string; images: ManagedImage[]; canCheckLicence: boolean; modelKey: string }) {
  const router = useRouter();
  const [list, setList] = React.useState(images);
  React.useEffect(() => setList(images), [images]);
  const [file, setFile] = React.useState<File | null>(null);
  const [url, setUrl] = React.useState<string | null>(null);
  const [dims, setDims] = React.useState<{ w: number; h: number } | null>(null);
  const [offset, setOffset] = React.useState(0.5);
  const [source, setSource] = React.useState<(typeof SOURCES)[number][0]>("UPLOAD");
  const [scope, setScope] = React.useState<"model" | "unit">("model");
  const [busy, setBusy] = React.useState(false);
  const [drag, setDrag] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const third = source !== "UPLOAD";

  React.useEffect(() => { if (!file) { setUrl(null); setDims(null); return; } const u = URL.createObjectURL(file); setUrl(u); const im = new window.Image(); im.onload = () => setDims({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => setDims(null); im.src = u; return () => URL.revokeObjectURL(u); }, [file]);

  const crop = React.useMemo(() => {
    if (!dims || third) return null;
    const a = dims.w / dims.h, t = 4 / 3;
    return a > t ? { x: offset * (1 - t / a), y: 0, w: t / a, h: 1 } : { x: 0, y: offset * (1 - a / t), w: 1, h: a / t };
  }, [dims, offset, third]);

  const pick = (f: File | undefined | null) => { setError(null); if (!f) return; if (f.size > 15 * 1024 * 1024) return setError("That file is over 15 MB"); setFile(f); };

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!file) return;
    const fd = new FormData(e.currentTarget);
    fd.set("file", file); fd.set("itemId", itemId); fd.set("scope", scope); fd.set("source", source);
    if (crop) fd.set("crop", JSON.stringify(crop));
    if (third && fd.get("checkedLicence") !== "1") fd.set("checkedLicence", "0");
    setBusy(true); setError(null);
    const res = await fetch("/api/uploads/gear-image", { method: "POST", body: fd }).then((r) => r.json()).catch(() => ({ ok: false, message: "We could not upload that. Check your connection." }));
    setBusy(false);
    if (!res.ok) return setError(res.message);
    toast.success(res.status === "APPROVED" ? "Picture added" : "Added to the review queue");
    setFile(null); formRef.current?.reset(); router.refresh();
  }

  async function act(id: string, op: "COVER" | "DELETE") {
    const r = await manageImageAction(id, op).catch(() => ({ ok: false as const, message: "We could not save that." }));
    if (!r.ok) return toast.error(r.message);
    router.refresh();
  }
  async function move(i: number, d: -1 | 1) {
    const j = i + d; if (j < 0 || j >= list.length || list[i].scope !== list[j].scope) return;
    const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; setList(next);
    const sc = next[i].scope, ids = next.filter((x) => x.scope === sc).map((x) => x.id);
    const r = await reorderImagesAction(modelKey, sc === "unit" ? itemId : null, ids).catch(() => ({ ok: false as const, message: "We could not save the order." }));
    if (!r.ok) { toast.error(r.message); setList(images); } else router.refresh();
  }

  const cover = list.find((i) => i.status === "APPROVED" && i.isCover) ?? list.find((i) => i.status === "APPROVED");
  const preview: ResolvedImage | null = cover ? { id: cover.id, alt: itemName, width: cover.width, height: cover.height, src: { w640: cover.src, w1600: cover.src, original: cover.src }, attribution: cover.credit ? { text: cover.credit, url: null } : null } : null;
  const item = { name: itemName, category };

  return (
    <section className="mt-6 border-t border-line pt-4" aria-label="Catalogue pictures" data-image-manager>
      <h3 className="font-heading text-base font-semibold">Catalogue pictures</h3>
      <p className="mono mt-1 text-fg-muted">{list.length} / {MAX} · SHARED BY EVERY UNIT OF THIS MODEL</p>

      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Pictures">
        {list.map((i, n) => (
          <li key={i.id} data-image={i.id} data-status={i.status} className="min-w-0">
            <div className={cn("relative flex aspect-[4/3] items-center justify-center border bg-stage", i.isCover ? "border-accent" : "border-line")}>
              <Image src={i.src} alt={`${itemName}, picture ${n + 1}`} width={i.width} height={i.height} sizes="160px" className="max-h-full max-w-full object-contain" />
            </div>
            <p className="mono mt-1 text-fg-muted">{i.isCover ? "COVER · " : ""}{i.scope === "unit" ? "THIS UNIT · " : ""}{i.status === "PENDING_REVIEW" ? "WAITING FOR REVIEW" : i.status === "APPROVED" ? "LIVE" : "REJECTED"}</p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              <button type="button" aria-label={`Move picture ${n + 1} earlier`} disabled={n === 0} onClick={() => move(n, -1)} className="link-draw mono">←</button>
              <button type="button" aria-label={`Move picture ${n + 1} later`} disabled={n === list.length - 1} onClick={() => move(n, 1)} className="link-draw mono">→</button>
              {i.status === "APPROVED" && !i.isCover && i.scope === "model" && <button type="button" onClick={() => act(i.id, "COVER")} className="link-draw mono">COVER</button>}
              <button type="button" onClick={() => act(i.id, "DELETE")} className="link-draw mono text-fg-muted">DELETE</button>
            </div>
          </li>
        ))}
      </ul>

      {list.length < MAX && (
        <form ref={formRef} onSubmit={upload} className="mt-5 space-y-3">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
            className={cn("border border-dashed p-4 text-center", drag ? "border-accent bg-stage" : "border-line-strong")}>
            <label className="mono cursor-pointer text-ink">
              {file ? file.name.toUpperCase() : "DROP A PHOTO OR CHOOSE ONE"}
              <input type="file" name="pick" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
            <p className="mono mt-1 text-fg-muted">JPEG · PNG · WEBP · HEIC · UP TO 15 MB · 1200 PX OR MORE ON THE LONG EDGE</p>
          </div>

          {url && dims && !third && (
            <div>
              <div className="relative mx-auto aspect-[4/3] max-w-[320px] overflow-hidden border border-ink bg-stage" aria-label="4:3 frame">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="Your photo in the 4:3 frame" className="size-full object-cover" style={{ objectPosition: dims.w / dims.h > 4 / 3 ? `${offset * 100}% 50%` : `50% ${offset * 100}%` }} />
              </div>
              <label className="mono mt-2 block text-fg-muted">MOVE THE FRAME<input type="range" min={0} max={1} step={0.01} value={offset} onChange={(e) => setOffset(Number(e.target.value))} className="mt-1 block w-full" aria-label="Move the 4:3 frame" /></label>
            </div>
          )}

          <Select label="Where is this picture from?" value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
            {SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          {third && (
            <div className="space-y-3 border-l border-line pl-3">
              <Input label="Photographer or author" name="author" required />
              <Input label="Licence (for example CC BY-SA 4.0)" name="licence" required />
              <Input label="Link to the picture's page" name="sourceUrl" type="url" required />
              {canCheckLicence && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="checkedLicence" value="1" className="mt-1" />I&rsquo;ve checked the licence, so it can go live now</label>}
              {!canCheckLicence && <p className="mono text-fg-muted">THIS WAITS FOR A REVIEWER BEFORE IT SHOWS TO CUSTOMERS</p>}
            </div>
          )}
          <Select label="Whose picture is it?" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
            <option value="model">The model, shared by every unit</option>
            <option value="unit">This unit only</option>
          </Select>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" variant="primary" loading={busy} disabled={!file}>Add picture</Button>
        </form>
      )}

      <div className="mt-6" aria-label="Live preview">
        <p className="mono mb-2 text-fg-muted">HOW IT LOOKS</p>
        <div className="flex flex-wrap items-end gap-6">
          <figure><GearImage item={item} image={preview} width={160} framed /><figcaption className="mono mt-1 text-fg-muted">THE RACK</figcaption></figure>
          <figure><GearImage item={item} image={preview} width={64} /><figcaption className="mono mt-1 text-fg-muted">KIT ROW</figcaption></figure>
          <figure><GearImage item={item} image={preview} width={48} /><figcaption className="mono mt-1 text-fg-muted">PICK LIST</figcaption></figure>
        </div>
      </div>
    </section>
  );
}
