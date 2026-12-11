/**
 * Where to send someone after they sign in. Only a path on this site is ever accepted: anything with a scheme, a host,
 * a protocol-relative start, a backslash trick or a control character falls back to the default. Sign-in pages
 * themselves are never a destination, so nobody is bounced around in a loop.
 */
const LOOPS = ["/login", "/signup"];

export function safeNext(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  // Encoded tricks count too: what the path decodes to must be clean as well.
  try { const d = decodeURIComponent(raw); if (/[\u0000-\u001f\u007f\\]/.test(d) || d.startsWith("//")) return fallback; } catch { return fallback; }
  let url: URL;
  try { url = new URL(raw, "http://local.invalid"); } catch { return fallback; }
  if (url.origin !== "http://local.invalid") return fallback;
  if (LOOPS.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return fallback;
  return url.pathname + url.search + url.hash;
}

/** `/login?next=...` for a signed-out visitor to a protected path. */
export function loginUrlFor(path: string): string {
  const next = safeNext(path, "");
  return next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login";
}
