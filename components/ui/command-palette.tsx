"use client";
import * as React from "react";
import { Command } from "cmdk";
import { Dialog } from "radix-ui";
import { Search } from "lucide-react";

export interface CommandItem { id: string; label: string; hint?: string; onSelect: () => void }

/** ⌘K for the house console. Opens from anywhere on the page. */
export function CommandPalette({ items, open: controlled, onOpenChange }: { items: CommandItem[]; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  const [inner, setInner] = React.useState(false);
  const open = controlled ?? inner;
  const set = onOpenChange ?? setInner;
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); set(!open); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, set]);
  return (
    <Dialog.Root open={open} onOpenChange={set}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Dialog.Content aria-label="Command palette" className="fixed left-1/2 top-[18%] z-50 w-[calc(100%-32px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-modal border border-line bg-elevated shadow-elevated">
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Dialog.Description className="sr-only">Search for a page or action</Dialog.Description>
          <Command>
            <div className="flex items-center gap-2 border-b border-line px-4"><Search size={16} strokeWidth={1.5} className="text-ink-2" aria-hidden />
              <Command.Input placeholder="Search pages and actions" className="h-12 w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-3" /></div>
            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="p-6 text-center text-ink-2">Nothing matches that</Command.Empty>
              {items.map((i) => (
                <Command.Item key={i.id} value={i.label} onSelect={() => { i.onSelect(); set(false); }} className="flex min-h-11 cursor-pointer items-center justify-between rounded-control px-3 text-sm aria-selected:bg-iris-soft">
                  {i.label}{i.hint && <kbd className="font-mono text-xs text-ink-2">{i.hint}</kbd>}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
