"use client";
import * as React from "react";
import { submitWith } from "@/lib/ui/submit";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { QrCode, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropZone, Input, Select, Textarea } from "@/components/ui/inputs";
import { Odometer } from "@/components/ui/odometer";
import { Drawer } from "@/components/ui/overlays";
import { BLUR } from "@/components/ui/gear";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { CATEGORIES, CATEGORY_LABEL, MAX_PHOTOS_PER_ITEM, parseRupeesToPaise } from "@/lib/validation/item";
import { removePhotoAction, saveItemAction, type SaveState } from "@/app/(house)/catalogue/actions";
import type { ItemDTO, PhotoUrls } from "./types";
import { ImageManager } from "./image-manager";

const rupees = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2));

export function ItemDrawer({ open, onOpenChange, item, photoUrls, onCreated, onOpenQr, canCheckLicence = true }: {
  canCheckLicence?: boolean;
  open: boolean; onOpenChange: (o: boolean) => void; item: ItemDTO | null; photoUrls: PhotoUrls;
  onCreated: (id: string) => void; onOpenQr: (i: ItemDTO) => void;
}) {
  const router = useRouter();
  const [state, action, pending] = React.useActionState<SaveState, FormData>(saveItemAction, null);
  // A field error clears as soon as that field is edited, and comes back only if the next save still fails.
  const [touched, setTouched] = React.useState<string[]>([]);
  React.useEffect(() => setTouched([]), [state]);
  const raw = state && !state.ok ? state.errors ?? {} : {};
  const errors = Object.fromEntries(Object.entries(raw).filter(([k]) => !touched.includes(k)));
  const markTouched = (e: React.FormEvent<HTMLFormElement>) => {
    const name = (e.target as HTMLInputElement).name;
    if (name) setTouched((t) => (t.includes(name) ? t : [...t, name]));
  };

  const [value, setValue] = React.useState(item ? rupees(item.valuePaise) : "");
  const [depType, setDepType] = React.useState<"FIXED" | "PERCENT_OF_VALUE">(item?.depositType ?? "PERCENT_OF_VALUE");
  const [depAmount, setDepAmount] = React.useState(item ? (item.depositType === "FIXED" ? rupees(item.depositAmount) : String(item.depositAmount)) : "25");

  const createdId = state?.ok ? state.itemId : null;
  const itemId = item?.id ?? createdId;

  React.useEffect(() => {
    if (state?.ok) {
      if (state.created) { onCreated(state.itemId); toast.success("Item added. You can add photos now."); }
      else toast.success("Changes saved");
      router.refresh();
    } else if (state && !state.ok && state.message && !state.errors) toast.error(state.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Deposit preview uses the same domain function the booking flow will use.
  const valuePaise = parseRupeesToPaise(value);
  const depPaise = depType === "FIXED" ? parseRupeesToPaise(depAmount) : /^\d{1,3}$/.test(depAmount.trim()) ? Number(depAmount) : null;
  const preview = valuePaise !== null && depPaise !== null && (depType === "FIXED" || (depPaise >= 1 && depPaise <= 100))
    ? itemDepositPaise({ type: depType, amount: depPaise } as never, valuePaise) : null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} title={item ? "Edit item" : createdId ? "Item added" : "Add item"} description="Details appear on the booking and on the QR label.">
      <form onSubmit={submitWith(action)} onInput={markTouched} onChange={markTouched} className="space-y-4" noValidate>
        <input type="hidden" name="itemId" value={itemId ?? ""} />
        {state && !state.ok && state.message && <p role="alert" className="rounded-control border border-coral px-3 py-2 text-sm text-coral">{state.message}</p>}
        <Input name="name" label="Name" defaultValue={item?.name} error={errors.name} autoComplete="off" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select name="category" label="Category" defaultValue={item?.category ?? ""} error={errors.category}>
            <option value="" disabled>Choose</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </Select>
          <Input name="serial" label="Serial number" defaultValue={item?.serial} error={errors.serial} className="font-mono" autoComplete="off" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="value" label="Value (₹)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} error={errors.value} hint="Replacement value" className="tnum" />
          <Input name="dayRate" label="Day rate (₹)" inputMode="decimal" defaultValue={item ? rupees(item.dayRatePaise) : ""} error={errors.dayRate} className="tnum" />
        </div>

        <fieldset className="space-y-3 rounded-card border border-line p-4">
          <legend className="px-1 text-xs font-medium text-ink-2">Deposit rule</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select name="depositType" label="Type" value={depType} onChange={(e) => { const t = e.target.value as typeof depType; setDepType(t); setDepAmount(t === "FIXED" ? "" : "25"); }}>
              <option value="PERCENT_OF_VALUE">Percentage of value</option>
              <option value="FIXED">Fixed amount</option>
            </Select>
            <Input name="depositAmount" label={depType === "FIXED" ? "Amount (₹)" : "Percentage (%)"} inputMode="decimal" value={depAmount} onChange={(e) => setDepAmount(e.target.value)} error={errors.depositAmount} className="tnum" />
          </div>
          <p className="flex items-center justify-between rounded-control bg-sunken px-3 py-2 text-sm" aria-live="polite">
            <span className="text-ink-2">Held per booking</span>
            {preview === null ? <span className="text-ink-2">Enter a value and deposit</span> : <Odometer paise={preview} className="font-semibold" />}
          </p>
        </fieldset>

        <Textarea name="components" label="Components" defaultValue={item?.components.join("\n")} error={errors.components} hint="One per line. Staff tick each one at pickup and return." rows={5} />
        <Select name="status" label="Status" defaultValue={item?.status ?? "AVAILABLE"} error={errors.status}>
          <option value="AVAILABLE">Available</option>
          <option value="UNDER_REPAIR">Under repair</option>
          <option value="RETIRED">Retired</option>
        </Select>

        <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
          {item ? <Button type="button" variant="ghost" onClick={() => onOpenQr(item)}><QrCode size={16} strokeWidth={1.5} aria-hidden />QR label</Button> : <span />}
          <div className="flex gap-2">
            <Button type="button" onClick={() => onOpenChange(false)}>{createdId ? "Done" : "Cancel"}</Button>
            <Button type="submit" variant="primary" loading={pending}>{item || createdId ? "Save changes" : "Add item"}</Button>
          </div>
        </div>
      </form>

      {item?.modelKey && itemId && <ImageManager itemId={itemId} modelKey={item.modelKey} itemName={item.name} category={item.category} images={item.images} canCheckLicence={canCheckLicence} />}
      <Photos itemId={itemId} photos={item?.photos ?? []} urls={photoUrls} />
    </Drawer>
  );
}

function Photos({ itemId, photos, urls }: { itemId: string | null; photos: string[]; urls: PhotoUrls }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [hidden, setHidden] = React.useState<string[]>([]); // removed optimistically
  const visible = photos.filter((p) => !hidden.includes(p));

  async function upload(files: File[]) {
    if (!itemId) return;
    setBusy(true); setError(undefined);
    let failed: string | undefined;
    for (const file of files) {
      const body = new FormData();
      body.set("itemId", itemId); body.set("file", file);
      const res = await fetch("/api/uploads/item-photo", { method: "POST", body }).catch(() => null);
      const json = res ? await res.json().catch(() => null) : null;
      if (!res?.ok || !json?.ok) { failed = json?.message ?? "That upload did not go through. Try again"; break; }
    }
    setBusy(false);
    if (failed) setError(failed); else toast.success(files.length > 1 ? "Photos added" : "Photo added");
    router.refresh();
  }

  async function remove(path: string) {
    if (!itemId) return;
    setHidden((h) => [...h, path]);
    const r = await removePhotoAction(itemId, path).catch(() => ({ ok: false }));
    if (!r.ok) { setHidden((h) => h.filter((x) => x !== path)); toast.error("We could not remove that photo"); }
    else router.refresh();
  }

  return (
    <section className="mt-6 space-y-3 border-t border-line pt-4" aria-label="Photos">
      <h3 className="font-heading text-base font-semibold">Photos</h3>
      {!itemId ? <p className="text-sm text-ink-2">Add the item first, then you can upload photos.</p> : (
        <>
          {visible.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {visible.map((p, n) => (
                <li key={p} className="group relative aspect-square overflow-hidden rounded-control border border-line bg-sunken">
                  {urls[p] ? <Image src={urls[p]} alt={`Item photo ${n + 1}`} fill sizes="140px" placeholder="blur" blurDataURL={BLUR} className="object-cover" /> : null}
                  <button type="button" aria-label={`Remove photo ${n + 1}`} onClick={() => remove(p)}
                    className="absolute right-1 top-1 flex size-11 items-center justify-center rounded-control bg-canvas/80 text-ink-2 opacity-100 backdrop-blur hover:text-coral md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100">
                    <Trash2 size={16} strokeWidth={1.5} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {visible.length < MAX_PHOTOS_PER_ITEM ? (
            <DropZone label="Add photos" accept="image/jpeg,image/png,image/webp" state={busy ? "loading" : "idle"} error={error} onFiles={upload}
              hint={`JPEG, PNG or WebP, up to 5 MB. ${visible.length} of ${MAX_PHOTOS_PER_ITEM} added`} />
          ) : <p className="text-sm text-ink-2">You have added the maximum of {MAX_PHOTOS_PER_ITEM} photos.</p>}
        </>
      )}
    </section>
  );
}
