"use client";
import * as React from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/**
 * Should a signature moment play now? Only the first time this person sees it for this booking, and never
 * when they have asked for reduced motion. `force` replays it (for the design page). Until the browser has
 * decided, the settled state is shown, so nothing flashes.
 */
export function useShouldPlay(key: string, o: { force?: number; reduced?: boolean } = {}): boolean | null {
  const [play, setPlay] = React.useState<boolean | null>(null);
  useIsoLayoutEffect(() => {
    if (o.reduced) { setPlay(false); return; }
    if (o.force) { setPlay(true); return; }
    try {
      if (window.localStorage.getItem(key)) { setPlay(false); return; }
      window.localStorage.setItem(key, "1");
    } catch { /* private mode: play it, we just cannot remember */ }
    setPlay(true);
  }, [key, o.force, o.reduced]);
  return play;
}
