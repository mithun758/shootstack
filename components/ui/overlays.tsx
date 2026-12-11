"use client";
import * as React from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/components/motion/presets";

type Props = { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode };

function Shell({ open, onOpenChange, title, description, children, panelClass, from }: Props & { panelClass: string; from: { x?: number | string; y?: number | string; scale?: number } }) {
  const calm = useReducedMotion();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div className="fixed inset-0 z-40 bg-[var(--scrim)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? duration.reduced : duration.base }} />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div className={cn("fixed z-50 border border-line bg-elevated text-ink shadow-elevated", panelClass)}
                initial={{ opacity: 0, ...from }} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} exit={{ opacity: 0, ...from }}
                transition={{ ...spring, opacity: { duration: calm ? duration.reduced : duration.quick, ease: ease.standard } }}>
                <div className="flex items-start justify-between gap-4 border-b border-line p-4">
                  <div>
                    <Dialog.Title className="font-heading text-lg font-semibold">{title}</Dialog.Title>
                    {description ? <Dialog.Description className="mt-1 text-sm text-ink-2">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
                  </div>
                  <Dialog.Close aria-label="Close" className="flex size-11 items-center justify-center rounded-control text-ink-2 hover:bg-surface hover:text-ink"><X size={20} strokeWidth={1.5} /></Dialog.Close>
                </div>
                <div className="overflow-y-auto p-4">{children}</div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export const Modal = (p: Props) => (
  <Shell {...p} from={{ scale: 0.96, y: 8 }} panelClass="left-1/2 top-1/2 max-h-[85dvh] w-[calc(100%-32px)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-modal flex flex-col overflow-hidden" />
);
export const Drawer = (p: Props) => (
  <Shell {...p} from={{ x: 48 }} panelClass="right-0 top-0 flex h-dvh w-full max-w-[480px] flex-col rounded-l-modal overflow-hidden" />
);
export const BottomSheet = (p: Props) => (
  <Shell {...p} from={{ y: 48 }} panelClass="inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-modal overflow-hidden" />
);
