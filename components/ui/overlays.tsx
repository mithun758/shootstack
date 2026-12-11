"use client";
import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode };

/**
 * Radix behaviour (focus trap, escape, return focus), drawn as ruled panels: radius 0, hairline border, no shadow.
 * Entrances are transform and clip only, 280 ms on the house curve, via CSS so the Radix exit can finish.
 */
function Shell({ open, onOpenChange, title, description, children, panelClass }: Props & { panelClass: string }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay-scrim fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Dialog.Content className={cn("overlay-panel fixed z-50 border border-ink bg-canvas text-ink", panelClass)}>
          <div className="flex items-start justify-between gap-4 border-b border-line p-5">
            <div>
              <Dialog.Title className="display text-2xl">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mono mt-2 text-fg-muted">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Close" className="flex size-11 shrink-0 items-center justify-center text-ink-2 transition-colors duration-[var(--t-fast)] hover:text-accent"><X size={20} strokeWidth={1.5} /></Dialog.Close>
          </div>
          <div className="overflow-y-auto p-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const Modal = (p: Props) => (
  <Shell {...p} panelClass="overlay-modal left-1/2 top-1/2 max-h-[85dvh] w-[calc(100%-32px)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex flex-col overflow-hidden" />
);
export const Drawer = (p: Props) => (
  <Shell {...p} panelClass="overlay-drawer right-0 top-0 flex h-dvh w-full max-w-[480px] flex-col overflow-hidden border-y-0 border-r-0" />
);
export const BottomSheet = (p: Props) => (
  <Shell {...p} panelClass="overlay-sheet inset-x-0 bottom-0 flex max-h-[85dvh] flex-col overflow-hidden border-x-0 border-b-0" />
);
