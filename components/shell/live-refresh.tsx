"use client";
import * as React from "react";
import { useRouter } from "next/navigation";

type Snapshot = { ok: boolean; v: Record<string, number>; channels: Record<string, string> };
const POLL_MS = Number(process.env.NEXT_PUBLIC_LIVE_POLL_MS ?? 5000);
// While the live connection is up, polling is only a safety net. An explicit poll interval (set for tests) is kept as given.
const QUIET_POLL_MS = process.env.NEXT_PUBLIC_LIVE_POLL_MS ? POLL_MS : 30_000;

/**
 * Keeps an open page honest. A ping on the caller's own channels, or the poll when the connection is down, asks the
 * server "has anything changed for me?" and, when a counter has moved, refreshes the page in place. It never carries
 * data itself and never reads another person's counters.
 */
export function LiveRefresh({ initial }: { initial?: Record<string, number> } = {}) {
  const router = useRouter();
  const last = React.useRef<Record<string, number> | null>(initial ?? null);
  const live = React.useRef(false);
  const timer = React.useRef<number | null>(null);

  const check = React.useCallback(async (): Promise<Snapshot | null> => {
    const r = await fetch("/api/live", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return null;
    const s = (await r.json()) as Snapshot;
    const prev = last.current;
    last.current = s.v;
    if (prev && Object.keys(s.v).some((k) => (s.v[k] ?? 0) !== (prev[k] ?? 0))) { router.refresh(); window.dispatchEvent(new Event("ss:live")); }
    return s;
  }, [router]);

  React.useEffect(() => {
    let stopped = false;
    let teardown: (() => void) | null = null;

    const schedule = () => {
      if (stopped) return;
      timer.current = window.setTimeout(async () => { if (document.visibilityState === "visible") await check(); schedule(); }, live.current ? QUIET_POLL_MS : POLL_MS);
    };

    (async () => {
      const first = await check();
      schedule();
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!first || !url || !anon || stopped) return;
      try {
        const { createClient } = await import("@supabase/supabase-js");
        const sb = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 5 } } });
        const channels = Object.values(first.channels).map((topic) =>
          sb.channel(topic, { config: { broadcast: { self: false } } })
            .on("broadcast", { event: "ping" }, () => { void check(); })
            .subscribe((status) => { live.current = status === "SUBSCRIBED"; }));
        teardown = () => { channels.forEach((c) => { void sb.removeChannel(c); }); };
      } catch { live.current = false; }
    })();

    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; if (timer.current) window.clearTimeout(timer.current); document.removeEventListener("visibilitychange", onVisible); teardown?.(); };
  }, [check]);

  return null;
}
