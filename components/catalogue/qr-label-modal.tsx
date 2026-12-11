"use client";
import * as React from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/data";
import { Modal } from "@/components/ui/overlays";
import { qrLabelAction } from "@/app/(house)/catalogue/actions";
import type { ItemDTO } from "./types";

type Label = NonNullable<Awaited<ReturnType<typeof qrLabelAction>>>;

export function QrLabelModal({ item, onClose }: { item: ItemDTO | null; onClose: () => void }) {
  const [label, setLabel] = React.useState<Label | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setLabel(null); setFailed(false);
    if (!item) return;
    let live = true;
    qrLabelAction(item.id)
      .then((l) => { if (!live) return; if (l) setLabel(l); else setFailed(true); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [item]);

  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} title="QR label" description="Stick this on the item. Warehouse staff scan it at pickup and return.">
      <div className="space-y-4">
        {failed ? <p className="text-coral" role="alert">We could not make this label. Close and try again.</p>
          : !label ? <Skeleton className="h-40 w-full" />
          : (
            <div className="print-label mx-auto flex w-full max-w-[340px] items-center gap-4 rounded-card border border-line-strong bg-white p-4 text-black">
              <div className="size-28 shrink-0 [&>svg]:size-full" aria-label={`QR code ${label.code}`} role="img" dangerouslySetInnerHTML={{ __html: label.svg }} />
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wide text-neutral-600">{label.houseName}</p>
                <p className="mt-1 text-sm font-semibold leading-snug">{label.name}</p>
                <p className="mt-2 font-mono text-xs">{label.serial}</p>
                <p className="font-mono text-xs text-neutral-600">{label.code}</p>
              </div>
            </div>
          )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" disabled={!label} onClick={() => window.print()}><Printer size={16} strokeWidth={1.5} aria-hidden />Print label</Button>
        </div>
      </div>
    </Modal>
  );
}
