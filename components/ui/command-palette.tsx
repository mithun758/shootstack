"use client";
import * as React from "react";
import { Command } from "cmdk";
import { Dialog } from "radix-ui";
import { Search } from "lucide-react";

export interface CommandItem { id: string; label: string; hint?: string; group?: string; onSelect: () => void }

/**
 * ⌘K for the house console. Opens from anywhere on the page. Static commands are filtered as you type;
 * `search` adds live results (for example bookings and items) after a short pause.
 */
export function CommandPalette({ items, search, open: controlled, onOpenChange }: { items: CommandItem[]; search?: (q: string) => Promise<CommandItem[]>; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  const [inner, setInner] = React.useState(false);
  const open = controlled ?? inner;
  const set = onOpenChange ?? setInner;
  const [query, setQuery] = React.useState("");
  const [found, setFound] = React.useState<CommandItem[]>([]);
  const [searching, setSearching] = React.useState(false);

  React.useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); set(!open); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, set]);
  React.useEffect(() => { if (!open) { setQuery(""); setFound([]); } }, [open]);

  React.useEffect(() => {
    if (!search || query.trim().length < 2) { setFound([]); setSearching(false); return; }
    let live = true; setSearching(true);
    const t = setTimeout(() => { search(query).then((r) => live && setFound(r)).catch(() => live && setFound([])).finally(() => live && setSearching(false)); }, 180);
    return () => { live = false; clearTimeout(t); };
  }, [query, search]);

  const groups = [...new Set(items.map((i) => i.group ?? "Go to"))];
  const run = (i: CommandItem) => { i.onSelect(); set(false); };
  const row = (i: CommandItem) => (
    <Command.Item key={i.id} value={`${i.label} ${i.id}`} onSelect={() => run(i)} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-control px-3 text-sm aria-selected:bg-iris-soft">
      <span className="min-w-0 truncate">{i.label}</span>{i.hint && <kbd className="shrink-0 font-mono text-xs text-ink-2">{i.hint}</kbd>}
    </Command.Item>
  );
  return (
    <Dialog.Root open={open} onOpenChange={set}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Dialog.Content aria-label="Command palette" className="fixed left-1/2 top-[14%] z-50 w-[calc(100%-32px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-modal border border-line bg-elevated shadow-elevated">
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Dialog.Description className="sr-only">Search for a page, a booking or an item, or choose an action</Dialog.Description>
          <Command label="Command palette">
            <div className="flex items-center gap-2 border-b border-line px-4"><Search size={16} strokeWidth={1.5} className="text-ink-2" aria-hidden />
              <Command.Input value={query} onValueChange={setQuery} placeholder={search ? "Search pages, bookings and items" : "Search pages and actions"} className="h-12 w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-3" /></div>
            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="p-6 text-center text-ink-2">{searching ? "Searching..." : "Nothing matches that"}</Command.Empty>
              {found.length > 0 && <Command.Group heading="Results" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2">{found.map(row)}</Command.Group>}
              {groups.map((g) => <Command.Group key={g} heading={g} className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-2">{items.filter((i) => (i.group ?? "Go to") === g).map(row)}</Command.Group>)}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
