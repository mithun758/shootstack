import { NextResponse, type NextRequest } from "next/server";

/**
 * Passes the path being asked for to server components (a layout cannot see its own URL), so a signed-out visitor can
 * be sent to /login?next=<where they were going>. Nothing else happens here.
 */
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-next-path", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!_next/|api/|favicon.ico|.*\\..*).*)"] };
