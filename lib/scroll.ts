/** One passive, rAF-throttled scroll listener for the whole page. Subscribers get scrollY. */
type Fn = (y: number) => void;
const subs = new Set<Fn>();
let bound = false;
let ticking = false;

export function onScroll(fn: Fn): () => void {
  subs.add(fn);
  if (!bound && typeof window !== "undefined") {
    bound = true;
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { ticking = false; const y = window.scrollY; subs.forEach((f) => f(y)); });
    }, { passive: true });
  }
  fn(typeof window === "undefined" ? 0 : window.scrollY);
  return () => { subs.delete(fn); };
}
